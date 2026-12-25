import { isStation, nearLine, nearestStation } from './spot'
import { addDays, addMonths, daysBetween, shortDate, weekday } from './dates'
import {
  CAMP, CASH, DAY_RATE, ITEMS, ITEM_NAME, ITEM_UNIT, NOW, RULES, SITES, STAKES, STOPS, TODAY, toPayday, TRADES, TRADE_NAME, WORKERS,
  type Item, type Month, type Payment, type PlaceId, type Rates, type Site, type SiteId, type Spot, type Trade, type Worker,
} from './data'

/*
 * Everything that happens today is one entry in a list. Nothing is stored twice:
 * headcount, stock, wages and cash are always worked out from the records plus this list,
 * so every screen agrees, and undo is just dropping the last entry.
 */
export type AttendanceStatus = 'full' | 'half' | 'absent'
export interface Mark { workerId: number; present: boolean; status?: AttendanceStatus; otHours?: number }
export interface Move { workerId: number; from: PlaceId; to: SiteId; as: Trade; arrives: number; cost: number }
export interface Transfer { item: Item; from: SiteId; to: SiteId; qty: number; cost: number }
export interface Action {
  label: string
  moves: Move[]
  transfers: Transfer[]
  marks?: Mark[]
  reported?: SiteId
  need?: { site: SiteId; trade: Trade; more: number }
  delivery?: { site: SiteId; item: Item; days: number }
  used?: { site: SiteId; item: Item; qty: number }
  bought?: { site: SiteId; item: Item; qty: number }
  payment?: { id: string; days: number }
  /** Partial or full settlement of a scheduled bill/client payment today. */
  billPaid?: { id: string; amount: number }
  bill?: Payment
  expense?: { site: SiteId; kind: string; amount: number }
  event?: { date: string; title: string; site?: SiteId }
  progress?: { site: SiteId; done: number }
  /** Working days stopped, counting today. Zero means work has started again. */
  stop?: { site: SiteId; why: string; days: number }
  /** Where a site is, set or corrected today. */
  spot?: { site: SiteId; at: Spot }
  /** What a site is working on today. */
  work?: { site: SiteId; text: string }
  /** What the bank really held this morning, when it differs from the records. */
  bank?: { amount: number }
  /** What each trade is paid a day, from this week's wages on. */
  rates?: Rates
  /** Someone's last day. They stay on the list until Saturday's wages are paid. */
  left?: { workerId: number }
  hired?: Worker[]
  opened?: Site
}
export type State = readonly Action[]
/** A saved change: who made it and when, and what no longer applied by the time it arrived. */
export interface Entry extends Action { id: string; by: string; at: number; lost?: string; /** Made by the person signed in. */ own?: boolean }
/** Two phones can add things at the same moment, so a running number would clash. */
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000)
const add = (state: State, label: string, part: Partial<Action>): State => [...state, { label, moves: [], transfers: [], ...part }]

/**
 * Works something out once per list and remembers it. Every screen asks who is where hundreds of times, which took a slow
 * phone seconds by the end of a busy day. Safe only because a list is never changed in place: a change makes a new one.
 */
function once<T>(work: (state: State) => T) {
  const known = new WeakMap<State, T>()
  return (state: State): T => {
    if (!known.has(state)) known.set(state, work(state))
    return known.get(state)!
  }
}

// Words and numbers

/** A site from other records may not be named after a station. The maps need one, so take the nearest by pin, or by train time. */
const withStation = (s: Site): Site => isStation(s.stop ?? s.name) ? s : {
  ...s, stop: s.spot && nearLine(s.spot) ? nearestStation(s.spot) : STOPS.reduce((a, b) => (Math.abs(b[1] - s.railMin) < Math.abs(a[1] - s.railMin) ? b : a))[0],
}

/** Every site along the line, south to north, with any that started today. */
export const sites: (state: State) => readonly Site[] = once((state) => {
  const pins = new Map<SiteId, Spot>()
  const work = new Map<SiteId, string>()
  for (const a of state) {
    if (a.spot) pins.set(a.spot.site, a.spot.at)
    if (a.work) work.set(a.work.site, a.work.text)
  }
  // Derive the station and travel time from the latest pin. Undo restores the previous route too.
  return [...SITES, ...state.flatMap((a) => a.opened ?? [])].map(withStation).map((site) => {
    const s = work.has(site.id) ? { ...site, today: work.get(site.id)! } : site
    const spot = pins.get(s.id)
    if (!spot) return s
    const moved = { ...s, spot, sampleSpot: false }
    const stop = nearestStation(spot)
    if (!nearLine(spot, stop) || stop === (s.stop ?? s.name)) return moved
    return { ...moved, stop, railMin: STOPS.find(([name]) => name === stop)![1] }
  }).sort((a, b) => a.railMin - b.railMin)
})
export const site = (state: State, id: SiteId): Site => sites(state).find((s) => s.id === id)!
/** Left to right on screen. The camp sits next to Palghar, where it is. */
export function places(state: State): PlaceId[] {
  const all = sites(state), ids: PlaceId[] = all.map((s) => s.id)
  ids.splice(all.filter((s) => s.railMin <= CAMP.railMin).length, 0, 'camp')
  return ids
}
export const placeName = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.at : site(state, id).name)
const railMin = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.railMin : site(state, id).railMin)
export const count = (n: number, t: Trade) => `${n} ${TRADE_NAME[t][n === 1 ? 0 : 1]}`
export const qty = (n: number, item: Item) => `${n.toLocaleString('en-IN')} ${ITEM_UNIT[item][n === 1 ? 0 : 1]}`
export const rupees = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
export const crore = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : rupees(n))
export const clock = (min: number) =>
  `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'am' : 'pm'}`
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** The working day n days from today. On a Saturday, 1 is Monday. */
export const workday = (n: number) => (n <= 0 ? 'today' : `${WEEK[(weekday(TODAY) + n) % 6]}${n > 6 ? ' after next' : ''}`)
/** Working days from today as calendar days. Sunday is off. */
export const calendarDays = (n: number) => n + Math.floor((weekday(TODAY) + n) / 6)
/** Calendar day n from TODAY. After a week it names the month, so "Sat 9" can't mean two days. */
export const dateLabel = (n: number) => {
  if (n === 0) return 'Today'
  const [y, m, day] = TODAY.split('-').map(Number)
  const d = new Date(y, m - 1, day + n)
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()}${n > 7 ? ` ${d.toLocaleDateString('en-GB', { month: 'short' })}` : ''}`
}

// People

export const everyone: (state: State) => readonly Worker[] = once((state) => [...WORKERS, ...state.flatMap((a) => a.hired ?? [])])
/** Each worker's last move and last attendance mark today. */
const latest = once((state) => {
  const moves = new Map<number, Move>(), marks = new Map<number, Mark>()
  for (const a of state) {
    for (const m of a.moves) moves.set(m.workerId, m)
    for (const m of a.marks ?? []) marks.set(m.workerId, m)
  }
  return { moves, marks }
})
export const person = (state: State, id: number) => everyone(state).find((w) => w.id === id)!
export const firstName = (state: State, id: number) => person(state, id).name.split(' ')[0]
export const moveFor = (state: State, id: number) => latest(state).moves.get(id)
export const whereIs = (state: State, w: Worker): PlaceId => moveFor(state, w.id)?.to ?? w.place
const roleOf = (state: State, w: Worker): Trade => moveFor(state, w.id)?.as ?? w.trade
export const statusOf = (state: State, w: Worker): AttendanceStatus => {
  const m = latest(state).marks.get(w.id)
  if (!m) return w.present ? 'full' : 'absent'
  return m.status ?? (m.present ? 'full' : 'absent')
}
export const otOf = (state: State, w: Worker): number => latest(state).marks.get(w.id)?.otHours ?? 0
export const isIn = (state: State, w: Worker) => statusOf(state, w) !== 'absent'
export const hasReported = (state: State, id: SiteId) =>
  site(state, id).attendance !== null || state.some((a) => a.reported === id)
/** Why and for how long a site is stopped, or null while work goes on. */
export function stopped(state: State, id: PlaceId) {
  const stop = state.findLast((a) => a.stop?.site === id)?.stop ?? (id === 'camp' ? undefined : site(state, id)?.paused)
  return stop?.days ? stop : null
}
/** Exactly where a site is, or undefined until someone sets it. */
export const spotOf = (state: State, id: SiteId) => site(state, id)?.spot
export const workToday = (state: State, id: SiteId) => {
  const stop = stopped(state, id)
  return stop ? `Stopped, ${stop.why.toLowerCase()}` : site(state, id).today
}

/** Whether today is someone's last day, or was earlier this week. */
export const isLeaving = (state: State, w: Worker) => !!w.leaving || state.some((a) => a.left?.workerId === w.id)

/** How often someone came, over all their finished projects. Shown beside them, never used to pick who goes. */
export function record(w: Worker) {
  const past = w.past ?? [], days = past.reduce((n, p) => n + p.days, 0), came = past.reduce((n, p) => n + p.came, 0)
  return days ? { days, came, pct: Math.round((came / days) * 100) } : null
}

export interface Placed { worker: Worker; as: Trade; move?: Move }

const crews = once((state) => {
  const out: Record<string, Placed[]> = {}
  for (const worker of everyone(state)) {
    if (!isIn(state, worker)) continue
    const p = { worker, move: moveFor(state, worker.id), as: roleOf(state, worker) };
    (out[`${whereIs(state, worker)}:${p.as}`] ??= []).push(p)
  }
  return out
})
/** Everyone working at a place in a trade today, after moves and attendance. */
export const crewAt = (state: State, place: PlaceId, trade: Trade): readonly Placed[] => crews(state)[`${place}:${trade}`] ?? []
export const headcount = (state: State, p: PlaceId) => TRADES.reduce((n, t) => n + crewAt(state, p, t).length, 0)

export interface Cell { need: number; crew: readonly Placed[]; short: number; spare: number }
export function cell(state: State, place: PlaceId, trade: Trade): Cell {
  const crew = crewAt(state, place, trade)
  const more = state.reduce((n, a) => n + (a.need?.site === place && a.need.trade === trade ? a.need.more : 0), 0)
  const need = place === 'camp' || stopped(state, place) ? 0 : Math.max(0, site(state, place).need[trade] + more)
  return { need, crew, short: Math.max(0, need - crew.length), spare: Math.max(0, crew.length - need) }
}

/** A worker is paid the better of their own rate and the rate of the trade they cover, scaled by half-day + OT. */
export const payToday = (state: State, p: Placed) => Math.max(ratesOf(state)[p.worker.trade], ratesOf(state)[p.as])
export const wagesAt = (state: State, place: PlaceId) =>
  TRADES.reduce((sum, t) => sum + crewAt(state, place, t).reduce((s, p) => {
    return s + payToday(state, p) * dayFactor(statusOf(state, p.worker)) + otPay(state, p.worker.trade, otOf(state, p.worker))
  }, 0), 0)

export interface Candidate { worker: Worker; from: PlaceId; move: Move; leavesShort: number; secondSkill: boolean }

function planMove(state: State, worker: Worker, to: SiteId, as: Trade): Move {
  const from = whereIs(state, worker)
  const minutes = Math.abs(railMin(state, from) - railMin(state, to))
  const travel = from === to ? 0 : minutes <= 30 ? RULES.travelShort : RULES.travelLong
  // Someone already sent today finishes that trip first, and keeps the best rate it gave them.
  const start = moveFor(state, worker.id)?.arrives ?? NOW
  const earlier = state.flatMap((a) => a.moves).filter((m) => m.workerId === worker.id)
  const rates = ratesOf(state), rate = Math.max(rates[worker.trade], ...earlier.map((m) => rates[m.as]))
  return {
    workerId: worker.id, from, to, as,
    arrives: from === to ? start : start + RULES.getReadyMin + minutes,
    cost: travel + Math.max(0, rates[as] - rate),
  }
}

export function withMoves(state: State, to: SiteId, as: Trade, ids: number[]): State {
  if (!ids.length) return state
  return add(state, `${listOf(ids.map((id) => firstName(state, id)))} to ${site(state, to).name}`, {
    moves: ids.map((id) => planMove(state, person(state, id), to, as)),
  })
}

export const canMove = (state: State, w: Worker) =>
  isIn(state, w) && (!!moveFor(state, w.id) || w.place === 'camp' || hasReported(state, w.place))

/**
 * People who could cover a gap, best first: nobody left short, then own trade, then nearest, then cheapest.
 * Leaves out sites that have not reported.
 */
export function candidates(state: State, to: SiteId, trade: Trade, chosen: number[]): Candidate[] {
  return everyone(state).filter((w) =>
    canMove(state, w) && (w.trade === trade || w.also === trade) && !(whereIs(state, w) === to && roleOf(state, w) === trade))
    .map((worker) => {
      const from = whereIs(state, worker)
      const after = withMoves(state, to, trade, chosen.includes(worker.id) ? chosen : [...chosen, worker.id])
      return {
        worker, from, move: planMove(state, worker, to, trade),
        leavesShort: cell(after, from, roleOf(state, worker)).short,
        secondSkill: worker.trade !== trade,
      }
    })
    .sort((a, b) =>
      Math.sign(a.leavesShort) - Math.sign(b.leavesShort) ||
      Number(a.secondSkill) - Number(b.secondSkill) ||
      a.move.arrives - b.move.arrives ||
      a.move.cost - b.move.cost ||
      a.worker.id - b.worker.id)
}

/** Fill the gap one person at a time, never by opening a gap elsewhere or with someone who gets there too late. */
export function suggest(state: State, to: SiteId, trade: Trade): number[] {
  const picked: number[] = []
  for (let left = cell(state, to, trade).short; left > 0; left--) {
    const best = candidates(state, to, trade, picked)
      .find((c) => !picked.includes(c.worker.id) && !c.leavesShort && c.move.arrives <= stakes(state, to, trade).by)
    if (!best) break
    picked.push(best.worker.id)
  }
  return picked
}

/** What would happen if this one person went to that site. */
export function tryMove(state: State, workerId: number, to: SiteId) {
  const worker = person(state, workerId)
  const from = whereIs(state, worker), was = roleOf(state, worker)
  const wanted = (t: Trade) => cell(state, to, t).short > 0
  const as = worker.also && wanted(worker.also) && !wanted(worker.trade) ? worker.also : worker.trade
  const after = withMoves(state, to, as, [workerId])
  const move = after.at(-1)!.moves[0]
  return {
    after, move, as,
    fills: wanted(as),
    late: wanted(as) && move.arrives > stakes(state, to, as).by,
    leavesShort: Math.max(0, cell(after, from, was).short - cell(state, from, was).short),
  }
}

export const stakes = (state: State, s: SiteId, t: Trade) =>
  STAKES[`${s}:${t}`] ?? { by: 24 * 60, risk: `${site(state, s).today} will go slower.`, cost: 0 }

// Stock

export function stockAt(state: State, id: SiteId, item: Item) {
  const base = site(state, id).stock[item]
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
    .sort((a, b) => Math.abs(a.railMin - railMin(state, to)) - Math.abs(b.railMin - railMin(state, to)))[0]
}

const load = (n: number, item: Item) => `${qty(n, item)}${item === 'cement' ? ' of cement' : item === 'steel' ? ' of steel' : ''}`
export const withStock = (state: State, from: SiteId, to: SiteId, item: Item, n: number) =>
  add(state, `${load(n, item)} to ${site(state, to).name}`, { transfers: [{ item, from, to, qty: n, cost: RULES.tempoTrip }] })
/** New material at a site. What was paid for it on the spot leaves the bank today. */
export const withBought = (state: State, id: SiteId, item: Item, n: number, amount: number) =>
  add(state, `${load(n, item)} arrived at ${site(state, id).name}`,
    { bought: { site: id, item, qty: n }, ...(amount ? { expense: { site: id, kind: 'Material', amount } } : {}) })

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
export const withSpot = (state: State, id: SiteId, at: Spot) =>
  add(state, `${site(state, id).name} location set`, { spot: { site: id, at } })
export const withExpense = (state: State, id: SiteId, kind: string, amount: number) =>
  add(state, `${kind} for ${site(state, id).name}, ${rupees(amount)}`, { expense: { site: id, kind, amount } })
export const withEvent = (state: State, date: string, title: string, id?: SiteId) =>
  add(state, `${title}, ${shortDate(date)}`, { event: { date, title, site: id } })
export const withWork = (state: State, id: SiteId, text: string) =>
  add(state, `${site(state, id).name}: ${text}`, { work: { site: id, text } })
export const withBank = (state: State, amount: number) =>
  add(state, `Bank balance set to ${rupees(amount)}`, { bank: { amount } })
export function withRates(state: State, rates: Rates): State {
  const old = ratesOf(state), changed = TRADES.filter((t) => rates[t] !== old[t])
  if (!changed.length) return state
  const [t] = changed, name = TRADE_NAME[t][0]
  return add(state, changed.length > 1 ? 'Day rates changed' : `${name[0].toUpperCase()}${name.slice(1)} day rate set to ${rupees(rates[t])}`, { rates })
}
export const withLeft = (state: State, id: number) =>
  add(state, `${person(state, id).name} is leaving`, { left: { workerId: id } })
export const withProgress = (state: State, id: SiteId, done: number) =>
  add(state, `${site(state, id).name} is ${done}% built`, { progress: { site: id, done } })
export const withHire = (state: State, name: string, trade: Trade, place: PlaceId): State =>
  add(state, `${name} joined as ${TRADE_NAME[trade][0]}`, { hired: [{ id: newId(), name, trade, place, present: true, daysThisWeek: 1 }] })

// Projects

export function project(state: State, id: SiteId) {
  const s = site(state, id)
  const done = state.findLast((a) => a.progress?.site === id)?.progress!.done ?? s.workDone
  const own = payments(state).filter((p) => p.site === id)
  const settledOwn = settledPayments(state).filter((p) => p.site === id)
  // The records run to last night. A day's pay belongs to the site where each person works today, at their own rate
  // (scaled by half-day + OT); the extra for covering a better-paid trade is already in the cost of the move.
  const wagesToday = TRADES.flatMap((t) => crewAt(state, id, t)).reduce((n, p) => n + basePayToday(state, p.worker), 0)
  const dueTodayBills = own.reduce((n, p) => n + (p.inDays === 0 ? Math.max(0, -p.amount) : 0), 0)
    + settledOwn.reduce((n, p) => n + Math.max(0, -p.amount), 0)
  const committed = own.reduce((n, p) => n + (p.inDays > 0 ? Math.max(0, -p.amount) : 0), 0)
  const today = wagesToday + dueTodayBills
    + state.reduce((n, a) => n
      + (a.expense?.site === id ? a.expense.amount : 0)
      + [...a.moves, ...a.transfers].reduce((m, x) => m + (x.to === id ? x.cost : 0), 0), 0)
  const spent = s.spent + today + committed
  const spentPct = Math.round((spent / s.budget) * 100)
  const received = s.received
    + own.reduce((n, p) => n + (p.inDays === 0 ? Math.max(0, p.amount) : 0), 0)
    + settledOwn.reduce((n, p) => n + Math.max(0, p.amount), 0)
  return {
    done, spent, spentPct, received,
    /** Site bills due today and not marked paid yet. Counted in today. */
    unpaid: own.reduce((n, p) => n + (p.inDays === 0 ? Math.max(0, -p.amount) : 0), 0),
    /** Wages, travel, trips, expenses and bills paid/due today. */
    today,
    /** Site-assigned bills committed for upcoming days (included in spent, not in today). */
    committed,
    behind: s.planned - done,
    /** Where the money ends up if the rest costs the same per percent as the work so far. */
    overBudget: done > 0 ? (spent / done) * 100 - s.budget : 0,
    /** Our own money in the project until the client pays. */
    ownMoney: Math.max(0, spent - received),
  }
}

/**
 * When a project will really finish. The plan gives the pace so far: if 52% was planned by today with
 * 186 days left, the other 52% took about 201 days. The rest is assumed to go at the pace actually achieved,
 * and days lost to a stop are added. A site that started today has no pace yet, so it keeps its planned date.
 */
export function finishDate(state: State, id: SiteId) {
  const s = site(state, id)
  const { done } = project(state, id)
  const left = daysBetween(TODAY, s.finish)
  // Past the handover date the plan says nothing about pace, so count from the day work started.
  const elapsed = left > 0 && s.planned < 100 ? (left / (100 - s.planned)) * s.planned : s.started ? daysBetween(s.started, TODAY) : 0
  const lost = stopped(state, id)?.days ?? 0
  const likely = done >= 100 ? TODAY : done > 0 ? addDays(TODAY, lost + Math.min(3 * 365, elapsed > 0 ? Math.round((elapsed / done) * (100 - done)) : Math.max(0, left))) : null
  return { planned: s.finish, likely, late: likely ? daysBetween(s.finish, likely) : null, finished: done >= 100 }
}

/** One stop on a site's timeline. `next` ones are estimates at today's pace. */
export type Point = { date: string; what: string; built: number; planned: number; spent: number } & (
  | { when: 'past'; month: Month; cost: number }
  | { when: 'now' }
  | { when: 'next'; due: string; late: number })

/**
 * A site from its first month to handover. Past months come from the records, with the plan taken as a straight line from
 * the start to today. Coming stages slip or gain in step with the likely finish, at the cost per percent so far.
 */
export function timeline(state: State, id: SiteId): Point[] {
  const s = site(state, id), p = project(state, id), { likely, finished } = finishDate(state, id)
  const left = daysBetween(TODAY, s.finish), so = s.started ? daysBetween(s.started, TODAY) : 0
  const past = (s.history ?? []).map((month, i, all): Point => {
    const date = addDays(`${addMonths(month.month, 1)}-01`, -1)
    return { when: 'past', date, month, what: month.what, built: month.built, spent: month.spent, cost: month.spent - (all[i - 1]?.spent ?? 0), planned: Math.round((s.planned * daysBetween(s.started!, date)) / Math.max(1, so)) }
  })
  const now: Point = { when: 'now', date: TODAY, what: workToday(state, id), built: p.done, planned: s.planned, spent: p.spent }
  if (!likely || finished || left <= 0) return [...past, now]
  const toGo = daysBetween(TODAY, likely), total = (p.spent / p.done) * 100
  const next = [...s.stages.filter(([d]) => d > TODAY && d < s.finish), [s.finish, 'Handover'] as const].map(([due, what]): Point => {
    const part = daysBetween(TODAY, due) / left, date = addDays(TODAY, Math.round(toGo * part))
    return { when: 'next', date, due, what, late: daysBetween(due, date), built: Math.round(p.done + (100 - p.done) * part), planned: Math.round(s.planned + (100 - s.planned) * part), spent: p.spent + (total - p.spent) * part }
  })
  return [...past, now, ...next]
}

// Money

const dayFactor = (status: AttendanceStatus) => (status === 'full' ? 1 : status === 'half' ? 0.5 : 0)
/** What each trade is paid a day, with anything changed today. */
export const ratesOf = (state: State): Rates => state.findLast((a) => a.rates)?.rates ?? DAY_RATE
export const otPay = (state: State, trade: Trade, otHours: number) => Math.round(otHours * (ratesOf(state)[trade] / 8) * 1.5)
export const basePayToday = (state: State, w: Worker) => ratesOf(state)[w.trade] * dayFactor(statusOf(state, w)) + otPay(state, w.trade, otOf(state, w))
const daysWorked = (state: State, w: Worker) => w.daysThisWeek + dayFactor(statusOf(state, w)) - Number(w.present)
export const weekPay = (state: State, w: Worker) => ratesOf(state)[w.trade] * daysWorked(state, w) + otPay(state, w.trade, otOf(state, w)) + (w.owed ?? 0)
export { daysWorked }
export const weeklyWages = (state: State) => everyone(state).reduce((sum, w) => sum + weekPay(state, w), 0)
export const actionCost = (a: Action) => [...a.moves, ...a.transfers].reduce((n, x) => n + x.cost, 0) + (a.expense?.amount ?? 0)

/** Payments settled (fully or partially) today via `billPaid`. */
export function settledPayments(state: State): Payment[] {
  const base = new Map([...CASH.coming, ...state.flatMap((a) => a.bill ?? [])].map((c) => [c.id, c]))
  const out: Payment[] = []
  for (const a of state) {
    if (!a.billPaid) continue
    const p = base.get(a.billPaid.id)
    if (!p) continue
    const sign = p.amount < 0 ? -1 : 1
    const clean = p.what.replace(/\s+(paid|received)$/i, '')
    out.push({ id: `paid-${a.billPaid.id}-${out.length}`, inDays: 0, what: `${clean} · ${p.amount < 0 ? 'paid' : 'received'}`, amount: sign * a.billPaid.amount, site: p.site })
  }
  return out
}

/** Money due in or out, from the records and added today, remaining unpaid, on the dates expected now. */
export const payments = (state: State): Payment[] => {
  const paidBy = new Map<string, number>()
  for (const a of state) if (a.billPaid) paidBy.set(a.billPaid.id, (paidBy.get(a.billPaid.id) ?? 0) + a.billPaid.amount)
  return [...CASH.coming, ...state.flatMap((a) => a.bill ?? [])]
    .map((c) => {
      const paid = paidBy.get(c.id) ?? 0
      const remain = Math.max(0, Math.abs(c.amount) - paid)
      const inDays = Math.max(0, c.inDays + state.reduce((n, a) => n + (a.payment?.id === c.id ? a.payment.days : 0), 0))
      return { ...c, inDays, amount: (c.amount < 0 ? -1 : 1) * remain }
    })
    .filter((c) => c.amount !== 0)
}

/** What was in the bank this morning. */
export const bankOf = (state: State) => state.findLast((a) => a.bank)?.bank!.amount ?? CASH.bank

export interface CashRow { id: string; inDays: number; day: string; what: string; amount: number; balance: number }
/**
 * Every payment in date order with the cash left after it. The forecast runs to the last payment on the list, or to next
 * Saturday if that is later, and counts every payday on the way: bills being covered means little if wages are not.
 */
export function cashbook(state: State) {
  const moved = state.reduce((n, a) => n + actionCost(a) - (a.expense?.amount ?? 0), 0)
  const spent = state.reduce((n, a) => n + (a.expense?.amount ?? 0), 0)
  const due = payments(state)
  const settled = settledPayments(state)
  const rates = ratesOf(state)
  const aDay = everyone(state).reduce((n, w) => n + (isLeaving(state, w) ? 0 : rates[w.trade]), 0), week = aDay * RULES.workWeek
  const payday = toPayday()
  const paydays = Math.floor((Math.max(7 + payday, ...due.map((c) => c.inDays)) - payday) / 7)
  const lines = [
    // Before Saturday, the days still to come are counted as if everyone works them.
    { id: 'wages', inDays: payday, what: "This week's wages", amount: -(weeklyWages(state) + aDay * payday) },
    ...(moved ? [{ id: 'moves', inDays: 0, what: 'Travel and extra pay', amount: -moved }] : []),
    ...(spent ? [{ id: 'spent', inDays: 0, what: 'Site expenses', amount: -spent }] : []),
    ...settled,
    ...Array.from({ length: paydays }, (_, i) => ({ id: `wages${i + 1}`, inDays: payday + 7 * (i + 1), what: i ? 'Weekly wages' : "Next week's wages", amount: -week })),
    ...due,
    // On the same day money goes out before it comes in, so nothing leans on a client paying by the morning.
  ].sort((a, b) => a.inDays - b.inDays || Math.sign(a.amount) - Math.sign(b.amount))
  let balance = bankOf(state)
  const rows: CashRow[] = lines.map((l) => ({ ...l, day: dateLabel(l.inDays), balance: (balance += l.amount) }))
  // `first` is the first payment there isn't enough for. The lowest point can come weeks later.
  return { rows, lowest: rows.reduce((a, b) => (b.balance < a.balance ? b : a)), first: rows.find((r) => r.balance < 0) }
}

/** Cash left once everything due today is paid. The one figure every screen shows. */
export const cashToday = (state: State) => cashbook(state).rows.filter((r) => r.inDays === 0).at(-1)?.balance ?? bankOf(state)

/** The smallest bill we could ask to pay after the next money comes in, if that gets us there without running out. Wages can't wait. */
export function billToDelay(state: State) {
  const { rows, first } = cashbook(state)
  const income = first && rows.find((r) => r.amount > 0 && r.inDays >= first.inDays)
  if (!income) return null
  const bills = new Set(payments(state).map((p) => p.id))
  return rows.filter((r) => bills.has(r.id) && r.amount < 0 && r.inDays > 0 && r.inDays <= income.inDays)
    .sort((a, b) => b.amount - a.amount)
    .map((bill) => ({ bill, until: income.inDays + 1, after: withLatePayment(state, bill.id, income.inDays + 1 - bill.inDays) }))
    .find((o) => (cashbook(o.after).first?.inDays ?? Infinity) > o.until) ?? null
}

// What needs deciding

export type SiteDecision =
  | { kind: 'gap'; site: SiteId; trade: Trade; short: number; cost: number }
  | { kind: 'stock'; site: SiteId; item: Item; short: number }
export type Decision = SiteDecision | { kind: 'cash'; short: number; day: string }

export function siteDecisions(state: State, only?: SiteId): SiteDecision[] {
  const list = sites(state).filter((s) => !only || s.id === only)
  const gaps = list.flatMap((s) => TRADES.map((trade) => ({
    kind: 'gap' as const, site: s.id, trade, short: cell(state, s.id, trade).short, cost: stakes(state, s.id, trade).cost,
  }))).filter((g) => g.short > 0).sort((a, b) => b.cost - a.cost)
  const stock = list.flatMap((s) => ITEMS.map((item) => ({
    kind: 'stock' as const, site: s.id, item, short: stockAt(state, s.id, item)?.short ?? 0,
  }))).filter((c) => c.short > 0)
  return [...gaps, ...stock]
}
export function decisions(state: State): Decision[] {
  const { first } = cashbook(state)
  return [
    ...(first ? [{ kind: 'cash' as const, short: -first.balance, day: first.day }] : []),
    ...siteDecisions(state),
  ]
}

/**
 * Every fix a site can get right now, as one action with one undo. Worked out one at a time,
 * so nobody is sent twice and nothing is taken from a site that would then go short.
 */
export function fixAll(state: State, id: SiteId) {
  let s = state
  for (const d of siteDecisions(state, id)) {
    if (d.kind === 'gap') s = withMoves(s, id, d.trade, suggest(s, id, d.trade))
    else {
      const from = stockSource(s, id, d.item)
      if (from) s = withStock(s, from.id, id, d.item, d.short)
    }
  }
  const steps = s.slice(state.length)
  const moves = steps.flatMap((a) => a.moves), transfers = steps.flatMap((a) => a.transfers)
  if (!steps.length) return null
  const parts = [
    ...(moves.length ? [`${moves.length} ${moves.length === 1 ? 'worker' : 'workers'}`] : []),
    ...(transfers.length ? [`${transfers.length} ${transfers.length === 1 ? 'load' : 'loads'}`] : []),
  ]
  const after = add(state, `${listOf(parts)} to ${site(state, id).name}`, { moves, transfers })
  return { after, what: listOf(parts), steps: steps.length, cost: actionCost(after.at(-1)!), left: siteDecisions(after, id).length }
}

/** Later changes that only make sense while this one stands. */
export function dependents(state: readonly Entry[], id: string): Entry[] {
  const idx = state.findIndex((a) => a.id === id)
  if (idx < 0) return []
  const target = state[idx]
  const addedSites = new Set((target.opened ? [target.opened.id] : []) as SiteId[])
  const addedWorkers = new Set((target.hired ?? []).map((w) => w.id))
  const addedBills = new Set(target.bill ? [target.bill.id] : [])
  // A site or worker added today takes everything recorded for it along.
  if (!addedSites.size && !addedWorkers.size && !addedBills.size) return []
  return state.slice(idx + 1).filter((a) =>
    (a.reported && addedSites.has(a.reported))
    || (a.need && addedSites.has(a.need.site))
    || (a.delivery && addedSites.has(a.delivery.site))
    || (a.used && addedSites.has(a.used.site))
    || (a.bought && addedSites.has(a.bought.site))
    || (a.expense && addedSites.has(a.expense.site))
    || (a.progress && addedSites.has(a.progress.site))
    || (a.stop && addedSites.has(a.stop.site))
    || (a.spot && addedSites.has(a.spot.site))
    || (a.work && addedSites.has(a.work.site))
    || (a.left && addedWorkers.has(a.left.workerId))
    || (a.payment && addedBills.has(a.payment.id))
    || (a.billPaid && addedBills.has(a.billPaid.id))
    || a.moves.some((m) => addedWorkers.has(m.workerId) || addedSites.has(m.to) || (m.from !== 'camp' && addedSites.has(m.from)))
    || a.transfers.some((t) => addedSites.has(t.from) || addedSites.has(t.to))
    || (a.marks ?? []).some((m) => addedWorkers.has(m.workerId)),
  )
}

/** Plain list of what else changes between two states. Shown before anything is confirmed. Without `money` it leaves costs out. */
export function consequences(before: State, after: State, money = true): { text: string; bad: boolean }[] {
  const out: { text: string; bad: boolean }[] = []
  // New rates touch every site a little. What matters is Saturday's total and the bank.
  const paid = ratesOf(before) !== ratesOf(after)
  if (paid && money) out.push({ text: `This week's wages come to ${rupees(weeklyWages(after))}, ${weeklyWages(after) >= weeklyWages(before) ? 'up' : 'down'} from ${rupees(weeklyWages(before))}`, bad: false })
  for (const s of paid ? [] : sites(after)) {
    // A site that starts with this change has nothing to compare with.
    const old = sites(before).some((x) => x.id === s.id)
    const stop = stopped(after, s.id)
    if (stop && stop.days !== stopped(before, s.id)?.days) {
      out.push({ text: `${s.name} stops for ${dayCount(stop.days)}. Its ${headcount(after, s.id)} people are paid for today and free to send`, bad: true })
    }
    for (const t of TRADES) {
      const a = old ? cell(before, s.id, t).short : 0, b = cell(after, s.id, t).short
      if (b > a) out.push({ text: `${s.name} will be ${count(b, t)} short. ${stakes(after, s.id, t).risk}`, bad: true })
      if (b < a && !stop) out.push({ text: b ? `${s.name} is still ${count(b, t)} short` : `${s.name} has all its ${TRADE_NAME[t][1]}`, bad: b > 0 })
    }
    for (const i of ITEMS) {
      const b = stockAt(after, s.id, i)
      if (!b) continue
      const a = { short: old ? stockAt(before, s.id, i)!.short : 0 }
      if (b.short > a.short) out.push({ text: `${s.name} runs out of ${i} before ${b.truck}, ${qty(b.short, i)} short`, bad: true })
      if (b.short < a.short) out.push({ text: b.short ? `${s.name} is still ${qty(b.short, i)} short` : `${s.name} has enough ${i} until ${b.truck}`, bad: b.short > 0 })
    }
    if (!old) continue
    const p = project(before, s.id), q = project(after, s.id)
    if (money && q.today !== p.today) {
      out.push({ text: `${s.name} costs ${rupees(Math.abs(q.today - p.today))} ${q.today > p.today ? 'more' : 'less'}`, bad: false })
    }
    if (!money && q.done !== p.done) out.push({ text: `${s.name} is ${q.done}% built`, bad: false })
    if (money && (q.spentPct !== p.spentPct || q.done !== p.done)) {
      out.push({ text: `${s.name} is ${q.done}% built with ${q.spentPct}% of the budget spent`, bad: q.spentPct - q.done > 5 })
    }
    const f = finishDate(before, s.id), g = finishDate(after, s.id)
    if (f.likely !== g.likely) {
      out.push(g.finished ? { text: `${s.name} is finished`, bad: false } : g.likely
        ? { text: `${s.name} should now finish around ${shortDate(g.likely, true)}${g.late! > 0 ? `, ${g.late} days late` : ', on time'}`, bad: g.late! > 0 }
        : { text: `${s.name} has no finish date without progress`, bad: true })
    }
  }
  if (!money) return out
  const cash = (s: State) => {
    const { first, lowest } = cashbook(s)
    if (!first) return `Lowest cash becomes ${rupees(lowest.balance)}, ${lowest.day}`
    return `Cash runs out: ${rupees(-first.balance)} short on ${first.day}${lowest === first ? '' : `, ${rupees(-lowest.balance)} by ${lowest.day}`}`
  }
  if (cash(before) !== cash(after)) out.push({ text: cash(after), bad: !!cashbook(after).first })
  return out
}
