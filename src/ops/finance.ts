// Project spending/progress, finish-date forecasting, timelines, wages, cashbook, and bill relief.
import { CASH, DAY_RATE, RULES, TODAY, TRADES, type Month, type Payment, type SiteId, type Trade, type Worker, type Rates, TRADE_NAME, toPayday, LEDGER, type LedgerRow, COSTS, type Costs } from '../data'
import { addDays, addMonths, daysBetween } from '../dates'
import { dateLabel, site, type Action, type AttendanceStatus, type State, rupees, add } from './core'
import { crewAt, everyone, person, otOf, statusOf, stopped, workToday, isLeaving } from './people'
import { withLatePayment } from './stock'

export const dayFactor = (status: AttendanceStatus) => (status === 'full' ? 1 : status === 'half' ? 0.5 : 0)
/** What each trade is paid a day, with anything changed today. */
export const ratesOf = (state: State): Rates => state.findLast((a) => a.rates)?.rates ?? DAY_RATE
/** This person's own rate, or the one for their trade. */
export const rateOf = (state: State, w: Worker) => w.rate || ratesOf(state)[w.trade]
export const costsOf = (state: State): Costs => state.findLast((a) => a.costs)?.costs ?? { travelShort: RULES.travelShort, travelLong: RULES.travelLong, tempoTrip: RULES.tempoTrip, ...COSTS }
export const withCosts = (state: State, costs: Costs): State => {
  const old = costsOf(state)
  return old.travelShort === costs.travelShort && old.travelLong === costs.travelLong && old.tempoTrip === costs.tempoTrip ? state : add(state, 'Travel and tempo costs changed', { costs })
}
export const withAdvance = (state: State, id: number, amount: number): State =>
  add(state, `Advance of ${rupees(amount)} to ${person(state, id).name}`, { advance: { workerId: id, amount } })
export function withRates(state: State, rates: Rates): State {
  const old = ratesOf(state), changed = TRADES.filter((t) => rates[t] !== old[t])
  if (!changed.length) return state
  const [t] = changed, name = TRADE_NAME[t][0]
  return add(state, changed.length > 1 ? 'Day rates changed' : `${name[0].toUpperCase()}${name.slice(1)} day rate set to ${rupees(rates[t])}`, { rates })
}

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
  const earnedValue = s.budget * (done / 100)
  // Textbook EVM (PMI/PMBOK): EAC = BAC / CPI = spent / (done/100). Guarded at 10% built so early mobilization deposits don't distort the forecast.
  const canForecast = done >= 10 && spent > 0
  const cpi = canForecast ? earnedValue / spent : null
  const projectedCost = canForecast ? (spent / done) * 100 : null
  return {
    done, spent, spentPct, received,
    /** Site bills due today and not marked paid yet. Counted in today. */
    unpaid: own.reduce((n, p) => n + (p.inDays === 0 ? Math.max(0, -p.amount) : 0), 0),
    /** Wages, travel, trips, expenses and bills paid/due today. */
    today,
    /** Site-assigned bills committed for upcoming days (included in spent, not in today). */
    committed,
    behind: s.planned - done,
    /** Cost Performance Index (EV / AC) once at least 10% built. Above 1.0 is under budget. */
    cpi,
    /** Estimate at Completion (EAC = BAC / CPI = spent / (done/100)), guarded at 10% built. */
    projectedCost,
    /** Where the money ends up if the rest costs the same per percent as the work so far. */
    overBudget: projectedCost !== null ? projectedCost - s.budget : 0,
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
  if (s.handedOver) return { planned: s.finish, likely: s.handedOver, late: daysBetween(s.finish, s.handedOver), finished: true }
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

export const otPay = (state: State, trade: Trade, otHours: number, rate = ratesOf(state)[trade]) => Math.round(otHours * (rate / 8) * 1.5)
export const basePayToday = (state: State, w: Worker) => rateOf(state, w) * dayFactor(statusOf(state, w)) + otPay(state, w.trade, otOf(state, w), rateOf(state, w))
const daysWorked = (state: State, w: Worker) => w.daysThisWeek + dayFactor(statusOf(state, w)) - Number(w.present)
/** Wages earned this week, before any advance comes out. */
export const earned = (state: State, w: Worker) => rateOf(state, w) * daysWorked(state, w) + otPay(state, w.trade, otOf(state, w), rateOf(state, w)) + (w.owed ?? 0)
/** What is still to be handed over on Saturday. */
export const weekPay = (state: State, w: Worker) => Math.max(0, earned(state, w) - (w.advance ?? 0))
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

export interface CashRow { id: string; inDays: number; day: string; what: string; amount: number; balance: number }
/**
 * Every payment in date order with the cash left after it. The forecast runs to the last payment on the list, or to next
 * Saturday if that is later, and counts every payday on the way: bills being covered means little if wages are not.
 */
export function cashbook(state: State) {
  const advanced = state.reduce((n, a) => n + (a.advance?.amount ?? 0), 0)
  const moved = state.reduce((n, a) => n + actionCost(a) - (a.expense?.amount ?? 0), 0)
  const spent = state.reduce((n, a) => n + (a.expense?.amount ?? 0), 0)
  const due = payments(state)
  const settled = settledPayments(state)
  const aDay = everyone(state).reduce((n, w) => n + (isLeaving(state, w) ? 0 : rateOf(state, w)), 0), week = aDay * RULES.workWeek
  const payday = toPayday()
  const paydays = Math.floor((Math.max(7 + payday, ...due.map((c) => c.inDays)) - payday) / 7)
  const lines = [
    // Before Saturday, the days still to come are counted as if everyone works them.
    { id: 'wages', inDays: payday, what: "This week's wages", amount: -(weeklyWages(state) + aDay * payday) },
    ...(moved ? [{ id: 'moves', inDays: 0, what: 'Travel and extra pay', amount: -moved }] : []),
    ...(spent ? [{ id: 'spent', inDays: 0, what: 'Site expenses', amount: -spent }] : []),
    ...(advanced ? [{ id: 'advances', inDays: 0, what: 'Advances to workers', amount: -advanced }] : []),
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

/** Why the money runs out: what is in the bank, what has to go out by then, and the largest of it. */
export function cashWhy(state: State): string | undefined {
  const { rows, first } = cashbook(state)
  if (!first) return
  const out = rows.slice(0, rows.indexOf(first) + 1).filter((r) => r.amount < 0)
  const big = out.reduce((a, b) => (b.amount < a.amount ? b : a))
  // Site expenses are one line in the forecast. Name the entry behind most of it, so a mistyped amount can be found.
  const entry = big.id === 'spent' ? state.filter((a) => a.expense).sort((a, b) => b.expense!.amount - a.expense!.amount)[0] : undefined
  return `${rupees(bankOf(state))} in the bank against ${rupees(-out.reduce((n, r) => n + r.amount, 0))} to pay by then. The biggest is ${entry ? `the expense "${entry.label}"` : `${big.what.toLowerCase()}, ${rupees(-big.amount)}`}.`
}

/** What has gone out and come in today, one line each, with who entered it. */
export function todayLedger(state: State): LedgerRow[] {
  const name = (id?: string) => (id ? site(state, id).name : undefined)
  const rows = state.flatMap((a): LedgerRow[] => {
    const by = (a as { by?: string }).by
    const moved = [...a.moves, ...a.transfers].reduce((n, x) => n + x.cost, 0)
    return [
      ...(a.expense ? [{ date: TODAY, what: a.expense.kind, amount: -a.expense.amount, site: name(a.expense.site), by }] : []),
      ...(moved ? [{ date: TODAY, what: a.label, amount: -moved, site: name([...a.moves, ...a.transfers][0].to), by }] : []),
      ...(a.advance ? [{ date: TODAY, what: a.label.replace(/ of ₹[\d,]+/, ''), amount: -a.advance.amount, by }] : []),
    ]
  })
  return [...rows, ...settledPayments(state).map((p) => ({ date: TODAY, what: p.what, amount: p.amount, site: name(p.site) }))]
}

/** Every payment on record, newest first. */
export const ledger = (state: State) => [...todayLedger(state).reverse(), ...[...LEDGER].reverse()]

/** What was in the bank this morning. */
export const bankOf = (state: State) => state.findLast((a) => a.bank)?.bank!.amount ?? CASH.bank
export const withBank = (state: State, amount: number) =>
  add(state, `Bank balance set to ${rupees(amount)}`, { bank: { amount } })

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
