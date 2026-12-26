import { CASH, CONTACTS, DAY_RATE, LEDGER, load, MATERIALS, NOTES, SITES, STAKES, TODAY, toPayday, type Dataset, type Item, type Month, type Site, type Stock, type Worker, COSTS } from './data'
import { addDays, daysBetween, weekday } from './dates'
import * as ops from './ops'
import { settle } from './settle'

/*
 * Closing a day: what was recorded today becomes the records for the next working day. It runs on the server, with the
 * same rules as the screens, so the figures everyone saw in the evening are the ones they start with in the morning.
 */

export const nextWorkday = (day: string) => addDays(day, weekday(day) === 5 ? 2 : 1)
/** Sunday is off, so it belongs to Saturday. */
export const bookDay = (date: string) => (weekday(date) === 6 ? addDays(date, -1) : date)


/** The records for the next working day. On an `idle` day nobody opened the app, so no work, pay or material is counted. */
export function closeDay(state: ops.State, idle = false): Dataset {
  const next = nextWorkday(TODAY), gap = daysBetween(TODAY, next), payday = toPayday() === 0
  const settled = ops.settledPayments(state)

  const sites = ops.sites(state).map((s): Site => {
    const p = ops.project(state, s.id), stop = ops.stopped(state, s.id)
    // A bill that was due but not marked paid stays on the list, so it isn't spending yet.
    const spent = s.spent + (idle ? 0 : p.today - p.unpaid)
    const from = s.planFrom ?? { date: TODAY, planned: s.planned }, whole = daysBetween(from.date, s.finish)
    const month: Month = { month: TODAY.slice(0, 7), built: p.done, spent, crew: s.need, what: s.today }
    const stock: Partial<Record<Item, Stock>> = {}
    for (const item of ops.items(state)) {
      const k = ops.stockAt(state, s.id, item)
      if (!k) continue
      const came = k.days === 0 && state.some((a) => a.bought?.site === s.id && a.bought.item === item)
      stock[item] = { have: Math.max(0, k.have - (idle ? 0 : k.today)), perDay: k.perDay, days: came ? ops.TRUCK_EVERY : Math.max(0, k.days - 1) }
    }
    return {
      ...s, stock, spent, planFrom: from, attendance: null, workDone: p.done, started: s.started ?? TODAY,
      planned: whole > 0 ? Math.min(100, Math.round(from.planned + ((100 - from.planned) * daysBetween(from.date, next)) / whole)) : 100,
      received: s.received + settled.reduce((n, x) => n + (x.site === s.id ? Math.max(0, x.amount) : 0), 0),
      paused: stop && stop.days > 1 ? { why: stop.why, days: stop.days - 1 } : undefined,
      history: next.slice(0, 7) === TODAY.slice(0, 7) ? s.history : [...(s.history ?? []), month],
    }
  })

  const pay = (w: Worker) => (idle ? ops.weekPay([], w) - ops.basePayToday([], w) : ops.weekPay(state, w))
  const all = ops.everyone(state)
  const open = new Set(ops.sites(state).map((s) => s.id))
  const workers = all.filter((w) => !(payday && ops.isLeaving(state, w))).map((w): Worker => {
    const present = !ops.isLeaving(state, w)
    const worked = payday ? 0 : idle ? w.daysThisWeek - Number(w.present) : ops.daysWorked(state, w)
    return {
      ...w, present, place: ops.whereIs(state, w), daysThisWeek: worked + Number(present),
      owed: payday ? 0 : (w.owed ?? 0) + (idle ? 0 : ops.otPay(state, w.trade, ops.otOf(state, w), ops.rateOf(state, w))),
      // Saturday takes advances out of wages. What the week didn't cover is carried on.
      advance: (payday ? Math.max(0, (w.advance ?? 0) - (idle ? pay(w) + (w.advance ?? 0) : ops.earned(state, w))) : w.advance) || undefined,
      leaving: present ? undefined : true,
    }
  })

  const out = state.reduce((n, a) => n + ops.actionCost(a) + (a.advance?.amount ?? 0), 0) + (payday ? all.reduce((n, w) => n + pay(w), 0) : 0)
  const wagesPaid = payday ? all.reduce((n, w) => n + pay(w), 0) : 0
  // The last couple of thousand lines are kept, so the records don't grow without end.
  const ledger = [...LEDGER, ...ops.todayLedger(state), ...(wagesPaid ? [{ date: TODAY, what: 'Weekly wages', amount: -wagesPaid }] : [])].slice(-2000)
  // A day nobody opened the app has nothing to say about who came.
  const roll = idle ? [] : [{ day: TODAY, rows: all.map((w) => ({ id: String(w.id), name: w.name, trade: w.trade, site: ops.whereIs(state, w), status: ops.statusOf(state, w), ot: ops.otOf(state, w) })) }]
  return {
    today: next, sites, workers, ledger, roll,
    costs: ops.costsOf(state),
    cash: {
      bank: ops.bankOf(state) + settled.reduce((n, p) => n + p.amount, 0) - out,
      // Money still owed outlives a removed site.
      coming: ops.payments(state).map((p) => ({ ...p, site: p.site && open.has(p.site) ? p.site : undefined, inDays: Math.max(0, p.inDays - gap) })),
    },
    rates: ops.ratesOf(state),
    materials: [...ops.materials(state)],
    contacts: [...ops.contacts(state)],
    notes: [...NOTES, ...state.flatMap((a) => a.event ?? [])].filter((n) => n.date >= next && (!n.site || open.has(n.site))),
  }
}

/** Closes every working day up to `to`. Days in between, when nobody opened the app, count as idle. */
export function rollTo(records: Dataset, day: string, list: ops.Entry[], to: string): Dataset {
  const name = records.name
  let pack: Dataset = { ...records, today: day }, changes = list
  const roll: NonNullable<Dataset['roll']> = []
  for (let d = day, idle = false; d < to; d = nextWorkday(d), idle = true) {
    load(pack)
    pack = { ...closeDay(settle(changes), idle), name }
    roll.push(...pack.roll!)
    changes = []
  }
  return roll.length ? { ...pack, roll } : pack
}

/** The records as they stand, for a backup. */
export const recordsNow = (): Dataset => ({ today: TODAY, sites: SITES, workers: ops.everyone([]) as Worker[], cash: CASH, notes: NOTES, stakes: STAKES, rates: DAY_RATE, materials: MATERIALS, contacts: CONTACTS, ledger: LEDGER, costs: COSTS })
