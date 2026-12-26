// Worker location, attendance (full/half/absent + OT), crew allocations, and reassignment suggestions.
import { NOW, RULES, STAKES, TRADES, WORKERS, type PlaceId, type SiteId, type Trade, type Worker } from '../data'
import { add, listOf, once, SAME_DAY, site, travelMin, type AttendanceStatus, type Mark, type Move, type State, sites } from './core'
import { dayFactor, otPay, ratesOf, rateOf, costsOf } from './finance'

// People

const allWorkers: (state: State) => readonly Worker[] = once((state) => {
  const edits = state.flatMap((a) => a.editWorker ?? [])
  const given = new Map<number, number>()
  for (const a of state) if (a.advance) given.set(a.advance.workerId, (given.get(a.advance.workerId) ?? 0) + a.advance.amount)
  return [...WORKERS, ...state.flatMap((a) => a.hired ?? [])].map((w) => edits.reduce<Worker>((out, e) => (e.id === out.id ? { ...out, ...e } : out), w))
    .map((w) => (given.has(w.id) ? { ...w, advance: (w.advance ?? 0) + given.get(w.id)! } : w))
})
export const everyone: (state: State) => readonly Worker[] = once((state) => {
  const gone = new Set(state.flatMap((a) => a.removed?.workerId ?? []))
  return allWorkers(state).filter((w) => !gone.has(w.id))
})
/** Removed or handed over: whoever was there is back at the camp. */
const closedSites = once((state) => new Set<PlaceId>([...state.flatMap((a) => a.closed?.site ?? []), ...sites(state).filter((s) => s.handedOver).map((s) => s.id)]))
/** Each worker's last move and last attendance mark today. */
const latest = once((state) => {
  const moves = new Map<number, Move>(), marks = new Map<number, Mark>()
  for (const a of state) {
    for (const m of a.moves) moves.set(m.workerId, m)
    for (const m of a.marks ?? []) marks.set(m.workerId, m)
  }
  return { moves, marks }
})
export const person = (state: State, id: number) => allWorkers(state).find((w) => w.id === id)!
export const firstName = (state: State, id: number) => person(state, id).name.split(' ')[0]
export const moveFor = (state: State, id: number) => latest(state).moves.get(id)
export const whereIs = (state: State, w: Worker): PlaceId => {
  const at = moveFor(state, w.id)?.to ?? w.place
  return closedSites(state).has(at) ? 'camp' : at
}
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

/** Whether today is someone's last day, or was earlier this week. */
export const isLeaving = (state: State, w: Worker) => !!w.leaving || state.some((a) => a.left?.workerId === w.id)
/** Exactly where a site is, or undefined until someone sets it. */
export const spotOf = (state: State, id: SiteId) => site(state, id)?.spot
export const workToday = (state: State, id: SiteId) => {
  const stop = stopped(state, id)
  return stop ? `Stopped, ${stop.why.toLowerCase()}` : site(state, id).today
}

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
  const more = state.reduce((n, a) => (a.editSite?.id === place && a.editSite.need ? 0 : n + (a.need?.site === place && a.need.trade === trade ? a.need.more : 0)), 0)
  const need = place === 'camp' || stopped(state, place) ? 0 : Math.max(0, site(state, place).need[trade] + more)
  return { need, crew, short: Math.max(0, need - crew.length), spare: Math.max(0, crew.length - need) }
}

/** A worker is paid the better of their own rate and the rate of the trade they cover, scaled by half-day + OT. */
export const payToday = (state: State, p: Placed) => (p.as === p.worker.trade ? rateOf(state, p.worker) : Math.max(rateOf(state, p.worker), ratesOf(state)[p.as]))
export const wagesAt = (state: State, place: PlaceId) =>
  TRADES.reduce((sum, t) => sum + crewAt(state, place, t).reduce((s, p) => {
    return s + payToday(state, p) * dayFactor(statusOf(state, p.worker)) + otPay(state, p.worker.trade, otOf(state, p.worker), rateOf(state, p.worker))
  }, 0), 0)

export interface Candidate { worker: Worker; from: PlaceId; move: Move; leavesShort: number; secondSkill: boolean }

function planMove(state: State, worker: Worker, to: SiteId, as: Trade): Move {
  const from = whereIs(state, worker)
  const minutes = travelMin(state, from, to)
  // A long journey costs more than the usual fare: about ₹2 a kilometre.
  const fares = costsOf(state)
  const travel = from === to ? 0 : minutes <= 30 ? fares.travelShort : minutes <= 150 ? fares.travelLong : Math.round((minutes * 0.9) / 50) * 50
  // Someone already sent today finishes that trip first, and keeps the best rate it gave them.
  const start = moveFor(state, worker.id)?.arrives ?? NOW
  const earlier = state.flatMap((a) => a.moves).filter((m) => m.workerId === worker.id)
  const rates = ratesOf(state), rate = Math.max(rateOf(state, worker), ...earlier.map((m) => rates[m.as]))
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
    canMove(state, w) && travelMin(state, whereIs(state, w), to) <= SAME_DAY && (w.trade === trade || w.also === trade) && !(whereIs(state, w) === to && roleOf(state, w) === trade))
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

export { roleOf }
