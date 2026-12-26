// Material inventory runways, inter-site transfers, deliveries, and daily site report mutators.
import { ITEM_NAME, TRADE_NAME, type Item, type PlaceId, type Site, type SiteId, type Spot, type Trade, type Worker, TODAY } from '../data'
import { shortDate } from '../dates'
import { type Action, add, count, dateLabel, newId, qty, rupees, SAME_DAY, site, sites, travelMin, workday, type AttendanceStatus, type Mark, type State } from './core'
import { everyone, hasReported, otOf, person, statusOf, stopped, whereIs } from './people'
import { payments, costsOf } from './finance'

// Stock

/** Material usually comes about once a week. */
export const TRUCK_EVERY = 6
/** A fair guess at daily use: what came lasts until the next truck. */
export const guessUse = (n: number) => Math.max(1, Math.floor(n / TRUCK_EVERY))

/** What a site keeps of a material. One it did not start with counts from its first delivery. */
function kept(state: State, id: SiteId, item: Item) {
  const known = site(state, id).stock[item]
  if (known) return known
  const came = state.flatMap((a) => (a.bought?.site === id && a.bought.item === item ? [a.bought] : []))
  const first = came.find((b) => b.perDay) ?? came[0]
  return first && { have: 0, perDay: first.perDay ?? guessUse(first.qty), days: first.days ?? TRUCK_EVERY }
}

export function stockAt(state: State, id: SiteId, item: Item) {
  const base = kept(state, id, item)
  if (!base) return null
  const stop = stopped(state, id)
  let { have, days } = base
  let today = stop ? 0 : base.perDay
  for (const a of state) {
    for (const t of a.transfers) if (t.item === item) have += (t.to === id ? t.qty : 0) - (t.from === id ? t.qty : 0)
    if (a.delivery?.site === id && a.delivery.item === item) days += a.delivery.days
    if (a.used?.site === id && a.used.item === item) today = a.used.qty
    if (a.bought?.site === id && a.bought.item === item) have += a.bought.qty
  }
  days = Math.max(0, days)
  // Days after today when a stopped site uses nothing.
  const idle = Math.max(0, (stop?.days ?? 0) - 1)
  const wanted = today + base.perDay * Math.max(0, days - 1 - idle)
  return {
    have, days, today, perDay: base.perDay,
    truck: workday(days),
    /** Working days the stock lasts, counting today as the first. */
    lasts: have < today ? have / today : 1 + idle + (have - today) / base.perDay,
    short: Math.max(0, wanted - have),
    extra: Math.max(0, have - wanted),
  }
}

/** Nearest site that can give this much and still last until its own truck. */
export function stockSource(state: State, to: SiteId, item: Item) {
  const short = stockAt(state, to, item)?.short ?? 0
  return sites(state).filter((s) => s.id !== to && hasReported(state, s.id) && (stockAt(state, s.id, item)?.extra ?? 0) >= short)
    .filter((x) => travelMin(state, x.id, to) <= SAME_DAY)
    .sort((a, b) => travelMin(state, a.id, to) - travelMin(state, b.id, to))[0]
}

const load = (n: number, item: Item) => `${qty(n, item)}${item === 'blocks' ? '' : ` of ${ITEM_NAME[item].toLowerCase()}`}`
export const withStock = (state: State, from: SiteId, to: SiteId, item: Item, n: number) =>
  add(state, `${load(n, item)} to ${site(state, to).name}`, { transfers: [{ item, from, to, qty: n, cost: costsOf(state).tempoTrip }] })
/** New material at a site. What was paid for it on the spot leaves the bank today. */
export const withBought = (state: State, id: SiteId, item: Item, n: number, amount: number, plan?: { perDay: number; days: number }) =>
  add(state, `${load(n, item)} arrived at ${site(state, id).name}`,
    { bought: { site: id, item, qty: n, ...plan }, ...(amount ? { expense: { site: id, kind: 'Material', amount } } : {}) })

// Things that get reported

export function withAttendance(state: State, id: SiteId, present: Record<number, boolean>, statusMap?: Record<number, AttendanceStatus>): State {
  const crew = everyone(state).filter((w) => whereIs(state, w) === id)
  const targetStatus = (w: Worker): AttendanceStatus => {
    if (statusMap?.[w.id]) return statusMap[w.id]
    const prev = statusOf(state, w)
    const wantIn = present[w.id] ?? (prev !== 'absent')
    if (!wantIn) return 'absent'
    // Preserve an existing half-day mark when the site roll simply keeps the worker marked in.
    return prev === 'half' ? 'half' : 'full'
  }
  const marks: Mark[] = crew
    .map((w) => ({ w, nextStatus: targetStatus(w) }))
    .filter(({ w, nextStatus }) => nextStatus !== statusOf(state, w))
    .map(({ w, nextStatus }) => ({ workerId: w.id, present: nextStatus !== 'absent', status: nextStatus, otHours: nextStatus === 'absent' ? 0 : otOf(state, w) }))
  const here = crew.filter((w) => targetStatus(w) !== 'absent').length
  return add(state, `${site(state, id).name} attendance, ${here} of ${crew.length} in`, { marks, reported: id })
}
export const withMark = (state: State, id: number, present: boolean) =>
  add(state, `${person(state, id).name} marked ${present ? 'in' : 'absent'}`, { marks: [{ workerId: id, present, status: present ? 'full' : 'absent', otHours: 0 }] })
export const withMarkDetail = (state: State, id: number, status: AttendanceStatus, otHours = 0) => {
  const ot = status === 'absent' ? 0 : Math.max(0, Math.min(12, otHours))
  const desc = status === 'half' ? 'half day' : status === 'full' ? 'full day' : 'absent'
  return add(state, `${person(state, id).name} marked ${desc}${ot ? ` + ${ot}h OT` : ''}`, { marks: [{ workerId: id, present: status !== 'absent', status, otHours: ot }] })
}
/** Marks multiple workers absent at once, e.g. from evening call replies. */
export const withCallAbsent = (state: State, ids: number[]) => {
  const unique = [...new Set(ids)]
  if (!unique.length) return state
  return add(state, `${unique.length} ${unique.length === 1 ? 'worker' : 'workers'} marked absent (call reply)`, {
    marks: unique.map((workerId) => ({ workerId, present: false, status: 'absent' as const, otHours: 0 })),
  })
}
export const withNeed = (state: State, id: SiteId, trade: Trade, more: number) =>
  add(state, `${site(state, id).name} needs ${count(Math.abs(more), trade).replace(' ', more > 0 ? ' more ' : ' fewer ')}`, { need: { site: id, trade, more } })
const dayCount = (n: number) => `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`
/** Moves a truck later, or earlier when the days are below zero. */
export const withDelay = (state: State, id: SiteId, item: Item, days: number) =>
  add(state, `${ITEM_NAME[item]} for ${site(state, id).name} ${dayCount(days)} ${days < 0 ? 'early' : 'late'}`, { delivery: { site: id, item, days } })
export const withUse = (state: State, id: SiteId, item: Item, n: number) =>
  add(state, `${site(state, id).name} used ${qty(n, item)} today`, { used: { site: id, item, qty: n } })
/** Moves a payment later, or earlier when the days are below zero. */
export const withLatePayment = (state: State, id: string, days: number) =>
  add(state, `${payments(state).find((c) => c.id === id)!.what} moved ${dayCount(days)} ${days < 0 ? 'earlier' : 'later'}`, { payment: { id, days } })
/** Settles all or part of a scheduled bill/payment today. */
export const withBillPaid = (state: State, id: string, amount: number) => {
  const p = payments(state).find((c) => c.id === id)!
  const capped = Math.min(Math.abs(p.amount), Math.max(1, Math.round(amount)))
  return add(state, `${p.what}, ${rupees(capped)} ${p.amount < 0 ? 'paid' : 'received'} today`, { billPaid: { id, amount: capped } })
}
/** Money nobody planned for: out when the amount is below zero, in when it is above. */
export const withBill = (state: State, what: string, amount: number, inDays: number, id?: SiteId) =>
  add(state, `${what}, ${rupees(Math.abs(amount))} ${amount < 0 ? 'to pay' : 'coming in'} ${dateLabel(inDays).replace('Today', 'today')}`,
    { bill: { id: `bill${newId()}`, what, amount, inDays, site: id } })
export const withStop = (state: State, id: SiteId, why: string, days: number) =>
  add(state, `${site(state, id).name} ${days ? `stopped for ${dayCount(days)}, ${why.toLowerCase()}` : 'started again'}`, { stop: { site: id, why, days } })
export function withSite(state: State, s: Pick<Site, 'name' | 'kind' | 'project' | 'railMin' | 'stop' | 'spot' | 'need' | 'finish' | 'budget' | 'stock'>): State {
  const opened: Site = {
    ...s, id: `site${newId()}`, marathi: '', today: 'Setting up', attendance: { by: '', at: '' },
    workDone: 0, planned: 0, stages: [], spent: 0, received: 0,
  }
  return add(state, `New site, ${s.name}`, { opened })
}
export const withSiteEdit = (state: State, id: SiteId, change: Omit<NonNullable<Action['editSite']>, 'id'>) =>
  add(state, `${change.name ?? site(state, id).name}: details changed`, { editSite: { id, ...change } })
/** A finished site given to the client, early or not. Nothing more is needed there and its people are free. */
export const withHandover = (state: State, id: SiteId) =>
  add(state, `${site(state, id).name} handed over`, { progress: { site: id, done: 100 }, editSite: { id, handedOver: TODAY, need: { mason: 0, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 } } })
export const withReopened = (state: State, id: SiteId) =>
  add(state, `${site(state, id).name} reopened`, { editSite: { id, handedOver: '' } })
export const withSiteClosed = (state: State, id: SiteId) =>
  add(state, `${site(state, id).name} removed`, { closed: { site: id } })
export const withWorkerEdit = (state: State, id: number, change: { name?: string; trade?: Trade; phone?: string; rate?: number }) =>
  add(state, `${change.name ?? person(state, id).name}: details changed`, { editWorker: { id, ...change } })
export const withWorkerRemoved = (state: State, id: number) =>
  add(state, `${person(state, id).name} removed`, { removed: { workerId: id } })
export const withSpot = (state: State, id: SiteId, at: Spot) =>
  add(state, `${site(state, id).name} location set`, { spot: { site: id, at } })
export const withExpense = (state: State, id: SiteId, kind: string, amount: number) =>
  add(state, `${kind} for ${site(state, id).name}, ${rupees(amount)}`, { expense: { site: id, kind, amount } })
export const withEvent = (state: State, date: string, title: string, id?: SiteId) =>
  add(state, `${title}, ${shortDate(date)}`, { event: { date, title, site: id } })
export const withProgress = (state: State, id: SiteId, done: number) =>
  add(state, `${site(state, id).name} is ${done}% built`, { progress: { site: id, done } })
export const withWork = (state: State, id: SiteId, text: string) =>
  add(state, `${site(state, id).name}: ${text}`, { work: { site: id, text } })
export const withLeft = (state: State, id: number) =>
  add(state, `${person(state, id).name} is leaving`, { left: { workerId: id } })
/** Many people from one file, as one change with one undo. Ids are spread so none clash. */
export const withImport = (state: State, list: Pick<Worker, 'name' | 'trade' | 'place' | 'phone' | 'rate'>[]): State => {
  const base = Date.now() * 1000
  return add(state, `${list.length} ${list.length === 1 ? 'worker' : 'workers'} imported`, { hired: list.map((w, i) => ({ ...w, id: base + i, present: true, daysThisWeek: 1 })) })
}
export const withHire = (state: State, name: string, trade: Trade, place: PlaceId, phone?: string): State =>
  add(state, `${name} joined as ${TRADE_NAME[trade][0]}`, { hired: [{ id: newId(), name, trade, place, present: true, daysThisWeek: 1, ...(phone ? { phone } : {}) }] })
