import { addDays, daysBetween, shortDate } from './dates'
import {
  CAMP, CASH, DAY_RATE, ITEMS, ITEM_NAME, ITEM_UNIT, NOW, RULES, SITES, STAKES, TODAY, TRADES, TRADE_NAME, WORKERS,
  type Item, type PlaceId, type Site, type SiteId, type Trade, type Worker,
} from './data'

/*
 * Everything that happens today is one entry in a list. Nothing is stored twice:
 * headcount, stock, wages and cash are always worked out from the records plus this list,
 * so every screen agrees, and undo is just dropping the last entry.
 */
export interface Move { workerId: number; from: PlaceId; to: SiteId; as: Trade; arrives: number; cost: number }
export interface Transfer { item: Item; from: SiteId; to: SiteId; qty: number; cost: number }
export interface Action {
  label: string
  moves: Move[]
  transfers: Transfer[]
  marks?: { workerId: number; present: boolean }[]
  reported?: SiteId
  need?: { site: SiteId; trade: Trade; more: number }
  delivery?: { site: SiteId; item: Item; days: number }
  used?: { site: SiteId; item: Item; qty: number }
  payment?: { id: string; days: number }
  expense?: { site: SiteId; kind: string; amount: number }
  event?: { date: string; title: string; site?: SiteId }
  progress?: { site: SiteId; done: number }
  hired?: Worker[]
}
export type State = Action[]
const add = (state: State, label: string, part: Partial<Action>): State => [...state, { label, moves: [], transfers: [], ...part }]

// Words and numbers

export const site = (id: SiteId): Site => SITES.find((s) => s.id === id)!
export const placeName = (id: PlaceId) => (id === 'camp' ? CAMP.at : site(id).name)
const railMin = (id: PlaceId) => (id === 'camp' ? CAMP.railMin : site(id).railMin)
export const count = (n: number, t: Trade) => `${n} ${TRADE_NAME[t][n === 1 ? 0 : 1]}`
export const qty = (n: number, item: Item) => `${n.toLocaleString('en-IN')} ${ITEM_UNIT[item][n === 1 ? 0 : 1]}`
export const rupees = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
export const crore = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} cr` : `₹${(n / 1e5).toFixed(1)} lakh`)
export const clock = (min: number) =>
  `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'am' : 'pm'}`
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Working day n from today (Saturday). 1 is Monday. */
export const workday = (n: number) => (n <= 0 ? 'today' : n <= 6 ? WEEK[n - 1] : `${WEEK[(n - 1) % 6]} after next`)
/** Calendar day n from Saturday 26 December 2026. */
export const dateLabel = (n: number) => {
  if (n === 0) return 'Today'
  const d = new Date(2026, 11, 26 + n)
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()}`
}

// People

export const everyone = (state: State): Worker[] => [...WORKERS, ...state.flatMap((a) => a.hired ?? [])]
export const person = (state: State, id: number) => everyone(state).find((w) => w.id === id)!
export const firstName = (state: State, id: number) => person(state, id).name.split(' ')[0]
export const moveFor = (state: State, id: number) => state.flatMap((a) => a.moves).findLast((m) => m.workerId === id)
export const whereIs = (state: State, w: Worker): PlaceId => moveFor(state, w.id)?.to ?? w.place
export const isIn = (state: State, w: Worker) =>
  state.flatMap((a) => a.marks ?? []).findLast((m) => m.workerId === w.id)?.present ?? w.present
export const hasReported = (state: State, id: SiteId) =>
  site(id).attendance !== null || state.some((a) => a.reported === id)

export interface Placed { worker: Worker; as: Trade; move?: Move }

/** Everyone working at a place in a trade today, after moves and attendance. */
export function crewAt(state: State, place: PlaceId, trade: Trade): Placed[] {
  return everyone(state).filter((w) => isIn(state, w))
    .map((worker) => {
      const move = moveFor(state, worker.id)
      return { worker, move, place: move?.to ?? worker.place, as: move?.as ?? worker.trade }
    })
    .filter((p) => p.place === place && p.as === trade)
}
export const headcount = (state: State, p: PlaceId) => TRADES.reduce((n, t) => n + crewAt(state, p, t).length, 0)

export interface Cell { need: number; crew: Placed[]; short: number; spare: number }
export function cell(state: State, place: PlaceId, trade: Trade): Cell {
  const crew = crewAt(state, place, trade)
  const more = state.reduce((n, a) => n + (a.need?.site === place && a.need.trade === trade ? a.need.more : 0), 0)
  const need = place === 'camp' ? 0 : Math.max(0, site(place).need[trade] + more)
  return { need, crew, short: Math.max(0, need - crew.length), spare: Math.max(0, crew.length - need) }
}

/** A worker is paid the better of their own rate and the rate of the trade they cover. */
export const payToday = (p: Placed) => Math.max(DAY_RATE[p.worker.trade], DAY_RATE[p.as])
export const wagesAt = (state: State, place: PlaceId) =>
  TRADES.reduce((sum, t) => sum + crewAt(state, place, t).reduce((s, p) => s + payToday(p), 0), 0)

export interface Candidate { worker: Worker; from: PlaceId; move: Move; leavesShort: number; secondSkill: boolean }

function planMove(state: State, worker: Worker, to: SiteId, as: Trade): Move {
  const from = whereIs(state, worker)
  const minutes = Math.abs(railMin(from) - railMin(to))
  const travel = from === to ? 0 : minutes <= 30 ? RULES.travelShort : RULES.travelLong
  return {
    workerId: worker.id, from, to, as,
    arrives: from === to ? NOW : NOW + RULES.getReadyMin + minutes,
    cost: travel + Math.max(0, DAY_RATE[as] - DAY_RATE[worker.trade]),
  }
}

export function withMoves(state: State, to: SiteId, as: Trade, ids: number[]): State {
  if (!ids.length) return state
  return add(state, `${listOf(ids.map((id) => firstName(state, id)))} to ${site(to).name}`, {
    moves: ids.map((id) => planMove(state, person(state, id), to, as)),
  })
}

export const canMove = (state: State, w: Worker) =>
  isIn(state, w) && !moveFor(state, w.id) && (w.place === 'camp' || hasReported(state, w.place))

/**
 * People who could cover a gap, best first: nobody left short, then own trade, then nearest, then cheapest.
 * Leaves out sites that have not reported, and anyone already moved today.
 */
export function candidates(state: State, to: SiteId, trade: Trade, chosen: number[]): Candidate[] {
  return everyone(state).filter((w) =>
    canMove(state, w) && (w.trade === trade || w.also === trade) && !(w.place === to && w.trade === trade))
    .map((worker) => {
      const after = withMoves(state, to, trade, chosen.includes(worker.id) ? chosen : [...chosen, worker.id])
      return {
        worker, from: worker.place, move: planMove(state, worker, to, trade),
        leavesShort: cell(after, worker.place, worker.trade).short,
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

/** Fill the gap one person at a time, never by opening a gap elsewhere. */
export function suggest(state: State, to: SiteId, trade: Trade): number[] {
  const picked: number[] = []
  for (let left = cell(state, to, trade).short; left > 0; left--) {
    const best = candidates(state, to, trade, picked).find((c) => !picked.includes(c.worker.id) && !c.leavesShort)
    if (!best) break
    picked.push(best.worker.id)
  }
  return picked
}

/** What would happen if this one person went to that site. */
export function tryMove(state: State, workerId: number, to: SiteId) {
  const worker = person(state, workerId)
  const wanted = (t: Trade) => cell(state, to, t).short > 0
  const as = worker.also && wanted(worker.also) && !wanted(worker.trade) ? worker.also : worker.trade
  const after = withMoves(state, to, as, [workerId])
  const move = after.at(-1)!.moves[0]
  return {
    after, move, as,
    fills: wanted(as),
    late: wanted(as) && move.arrives > stakes(to, as).by,
    leavesShort: Math.max(0, cell(after, worker.place, worker.trade).short - cell(state, worker.place, worker.trade).short),
  }
}

export const stakes = (s: SiteId, t: Trade) =>
  STAKES[`${s}:${t}`] ?? { by: 24 * 60, risk: `${site(s).today} will go slower.`, cost: 0 }

// Stock

export function stockAt(state: State, id: SiteId, item: Item) {
  const base = site(id).stock[item]
  if (!base) return null
  let { have, days } = base
  let today = base.perDay
  for (const a of state) {
    for (const t of a.transfers) if (t.item === item) have += (t.to === id ? t.qty : 0) - (t.from === id ? t.qty : 0)
    if (a.delivery?.site === id && a.delivery.item === item) days += a.delivery.days
    if (a.used?.site === id && a.used.item === item) today = a.used.qty
  }
  const wanted = today + base.perDay * (days - 1)
  return {
    have, days, today, perDay: base.perDay,
    truck: workday(days),
    /** Working days the stock lasts, counting today as the first. */
    lasts: have <= today ? have / Math.max(1, today) : 1 + (have - today) / base.perDay,
    short: Math.max(0, wanted - have),
    extra: Math.max(0, have - wanted),
  }
}

/** Nearest site that can give this much and still last until its own truck. */
export function stockSource(state: State, to: SiteId, item: Item) {
  const short = stockAt(state, to, item)?.short ?? 0
  return SITES.filter((s) => s.id !== to && hasReported(state, s.id) && (stockAt(state, s.id, item)?.extra ?? 0) >= short)
    .sort((a, b) => Math.abs(a.railMin - site(to).railMin) - Math.abs(b.railMin - site(to).railMin))[0]
}

export const withStock = (state: State, from: SiteId, to: SiteId, item: Item, n: number) =>
  add(state, `${qty(n, item)}${item === 'cement' ? ' of cement' : item === 'steel' ? ' of steel' : ''} to ${site(to).name}`,
    { transfers: [{ item, from, to, qty: n, cost: RULES.tempoTrip }] })

// Things that get reported

export function withAttendance(state: State, id: SiteId, present: Record<number, boolean>): State {
  const crew = everyone(state).filter((w) => whereIs(state, w) === id)
  const marks = crew.filter((w) => (present[w.id] ?? isIn(state, w)) !== isIn(state, w))
    .map((w) => ({ workerId: w.id, present: present[w.id] }))
  const here = crew.filter((w) => present[w.id] ?? isIn(state, w)).length
  return add(state, `${site(id).name} attendance, ${here} of ${crew.length} in`, { marks, reported: id })
}
export const withMark = (state: State, id: number, present: boolean) =>
  add(state, `${person(state, id).name} marked ${present ? 'in' : 'absent'}`, { marks: [{ workerId: id, present }] })
export const withNeed = (state: State, id: SiteId, trade: Trade, more: number) =>
  add(state, `${site(id).name} needs ${count(Math.abs(more), trade).replace(' ', more > 0 ? ' more ' : ' fewer ')}`, { need: { site: id, trade, more } })
export const withDelay = (state: State, id: SiteId, item: Item, days: number) =>
  add(state, `${ITEM_NAME[item]} for ${site(id).name} ${days} day${days === 1 ? '' : 's'} late`, { delivery: { site: id, item, days } })
export const withUse = (state: State, id: SiteId, item: Item, n: number) =>
  add(state, `${site(id).name} used ${qty(n, item)} today`, { used: { site: id, item, qty: n } })
export const withLatePayment = (state: State, id: string, days: number) =>
  add(state, `${CASH.coming.find((c) => c.id === id)!.what} moved ${days} day${days === 1 ? '' : 's'} later`, { payment: { id, days } })
export const withExpense = (state: State, id: SiteId, kind: string, amount: number) =>
  add(state, `${kind} for ${site(id).name}, ${rupees(amount)}`, { expense: { site: id, kind, amount } })
export const withEvent = (state: State, date: string, title: string, id?: SiteId) =>
  add(state, `${title}, ${shortDate(date)}`, { event: { date, title, site: id } })
export const withProgress = (state: State, id: SiteId, done: number) =>
  add(state, `${site(id).name} is ${done}% built`, { progress: { site: id, done } })
export function withHire(state: State, name: string, trade: Trade, place: PlaceId): State {
  const id = Math.max(...everyone(state).map((w) => w.id)) + 1
  return add(state, `${name} joined as ${TRADE_NAME[trade][0]}`, { hired: [{ id, name, trade, place, present: true, daysThisWeek: 1 }] })
}

// Projects

export function project(state: State, id: SiteId) {
  const s = site(id)
  const done = state.findLast((a) => a.progress?.site === id)?.progress!.done ?? s.workDone
  const spent = s.spent + state.reduce((n, a) => n
    + (a.expense?.site === id ? a.expense.amount : 0)
    + [...a.moves, ...a.transfers].reduce((m, x) => m + (x.to === id ? x.cost : 0), 0), 0)
  const spentPct = Math.round((spent / s.budget) * 100)
  return {
    done, spent, spentPct,
    behind: s.planned - done,
    /** Where the money ends up if the rest costs the same per percent as the work so far. */
    overBudget: done > 0 ? (spent / done) * 100 - s.budget : 0,
    /** Our own money in the project until the client pays. */
    ownMoney: Math.max(0, spent - s.received),
  }
}

/**
 * When a project will really finish. The plan gives the pace so far: if 52% was planned by today with
 * 186 days left, the other 52% took about 201 days. The rest is assumed to go at the pace actually achieved.
 */
export function finishDate(state: State, id: SiteId) {
  const s = site(id)
  const { done } = project(state, id)
  const left = daysBetween(TODAY, s.finish)
  const elapsed = (left / (100 - s.planned)) * s.planned
  const likely = done >= 100 ? TODAY : done > 0 ? addDays(TODAY, Math.round((elapsed / done) * (100 - done))) : null
  return { planned: s.finish, likely, late: likely ? daysBetween(s.finish, likely) : null, finished: done >= 100 }
}

// Money

const daysWorked = (state: State, w: Worker) => w.daysThisWeek + Number(isIn(state, w)) - Number(w.present)
export const weekPay = (state: State, w: Worker) => DAY_RATE[w.trade] * daysWorked(state, w)
export { daysWorked }
export const weeklyWages = (state: State) => everyone(state).reduce((sum, w) => sum + weekPay(state, w), 0)
export const actionCost = (a: Action) => [...a.moves, ...a.transfers].reduce((n, x) => n + x.cost, 0) + (a.expense?.amount ?? 0)

export interface CashRow { id: string; inDays: number; day: string; what: string; amount: number; balance: number }
export function cashbook(state: State) {
  const moved = state.reduce((n, a) => n + actionCost(a) - (a.expense?.amount ?? 0), 0)
  const spent = state.reduce((n, a) => n + (a.expense?.amount ?? 0), 0)
  const lines = [
    { id: 'wages', inDays: 0, what: "This week's wages", amount: -weeklyWages(state) },
    ...(moved ? [{ id: 'moves', inDays: 0, what: 'Travel and extra pay', amount: -moved }] : []),
    ...(spent ? [{ id: 'spent', inDays: 0, what: 'Site expenses', amount: -spent }] : []),
    ...CASH.coming.map((c) => ({ ...c, inDays: c.inDays + state.reduce((n, a) => n + (a.payment?.id === c.id ? a.payment.days : 0), 0) })),
  ].sort((a, b) => a.inDays - b.inDays)
  let balance = CASH.bank
  const rows: CashRow[] = lines.map((l) => ({ ...l, day: dateLabel(l.inDays), balance: (balance += l.amount) }))
  return { rows, lowest: rows.reduce((a, b) => (b.balance < a.balance ? b : a)) }
}

/** Cash left once everything due today is paid. The one figure every screen shows. */
export const cashToday = (state: State) => cashbook(state).rows.filter((r) => r.inDays === 0).at(-1)!.balance

/** The smallest bill we could ask to pay after the next money comes in, if that keeps cash above zero. */
export function billToDelay(state: State) {
  const { rows } = cashbook(state)
  const income = rows.find((r) => r.amount > 0)
  if (!income) return null
  return rows.filter((r) => r.amount < 0 && r.inDays > 0 && r.inDays <= income.inDays)
    .sort((a, b) => b.amount - a.amount)
    .map((bill) => ({ bill, until: income.inDays + 1, after: withLatePayment(state, bill.id, income.inDays + 1 - bill.inDays) }))
    .find((o) => cashbook(o.after).lowest.balance >= 0) ?? null
}

// What needs deciding

export type SiteDecision =
  | { kind: 'gap'; site: SiteId; trade: Trade; short: number; cost: number }
  | { kind: 'stock'; site: SiteId; item: Item; short: number }
export type Decision = SiteDecision | { kind: 'cash'; short: number; day: string }

export function siteDecisions(state: State, only?: SiteId): SiteDecision[] {
  const sites = SITES.filter((s) => !only || s.id === only)
  const gaps = sites.flatMap((s) => TRADES.map((trade) => ({
    kind: 'gap' as const, site: s.id, trade, short: cell(state, s.id, trade).short, cost: stakes(s.id, trade).cost,
  }))).filter((g) => g.short > 0).sort((a, b) => b.cost - a.cost)
  const stock = sites.flatMap((s) => ITEMS.map((item) => ({
    kind: 'stock' as const, site: s.id, item, short: stockAt(state, s.id, item)?.short ?? 0,
  }))).filter((c) => c.short > 0)
  return [...gaps, ...stock]
}
export function decisions(state: State): Decision[] {
  const { lowest } = cashbook(state)
  return [
    ...(lowest.balance < 0 ? [{ kind: 'cash' as const, short: -lowest.balance, day: lowest.day }] : []),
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
  const after = add(state, `${listOf(parts)} to ${site(id).name}`, { moves, transfers })
  return { after, what: listOf(parts), steps: steps.length, cost: actionCost(after.at(-1)!), left: siteDecisions(after, id).length }
}

/** Plain list of what else changes between two states. Shown before anything is confirmed. */
export function consequences(before: State, after: State): { text: string; bad: boolean }[] {
  const out: { text: string; bad: boolean }[] = []
  for (const s of SITES) {
    for (const t of TRADES) {
      const a = cell(before, s.id, t).short, b = cell(after, s.id, t).short
      if (b > a) out.push({ text: `${s.name} will be ${count(b, t)} short. ${stakes(s.id, t).risk}`, bad: true })
      if (b < a) out.push({ text: b ? `${s.name} is still ${count(b, t)} short` : `${s.name} has all its ${TRADE_NAME[t][1]}`, bad: b > 0 })
    }
    for (const i of ITEMS) {
      const a = stockAt(before, s.id, i), b = stockAt(after, s.id, i)
      if (!a || !b) continue
      if (b.short > a.short) out.push({ text: `${s.name} runs out of ${i} before ${b.truck}, ${qty(b.short, i)} short`, bad: true })
      if (b.short < a.short) out.push({ text: b.short ? `${s.name} is still ${qty(b.short, i)} short` : `${s.name} has enough ${i} until ${b.truck}`, bad: b.short > 0 })
    }
    const p = project(before, s.id), q = project(after, s.id)
    if (q.spentPct !== p.spentPct || q.done !== p.done) {
      out.push({ text: `${s.name} is ${q.done}% built with ${q.spentPct}% of the budget spent`, bad: q.spentPct - q.done > 5 })
    }
    const f = finishDate(before, s.id), g = finishDate(after, s.id)
    if (f.likely !== g.likely) {
      out.push(g.finished ? { text: `${s.name} is finished`, bad: false } : g.likely
        ? { text: `${s.name} should now finish around ${shortDate(g.likely, true)}${g.late! > 0 ? `, ${g.late} days late` : ', on time'}`, bad: g.late! > 0 }
        : { text: `${s.name} has no finish date without progress`, bad: true })
    }
  }
  const a = cashbook(before).lowest, b = cashbook(after).lowest
  if (a.balance !== b.balance || a.day !== b.day) {
    out.push({
      text: b.balance < 0 ? `Cash runs out: ${rupees(-b.balance)} short on ${b.day}` : `Lowest cash becomes ${rupees(b.balance)}, ${b.day}`,
      bad: b.balance < 0,
    })
  }
  return out
}
