import { KIND_NAME, nameMaterial, STOPS, TODAY, TRADES } from './data'
import { addDays } from './dates'
import * as ops from './ops'
import { validSpot } from '../maps/spot'

/*
 * The list of changes comes from several phones, so nothing in it is taken on trust: one wrong value
 * would stop every screen at once. Anything this app could not have written is left out.
 */
type Check = (v: any, state: ops.State) => boolean
const text: Check = (v) => typeof v === 'string' && v.length <= 200
const yesNo: Check = (v) => typeof v === 'boolean'
const num = (min: number, max: number): Check => (v) => typeof v === 'number' && v >= min && v <= max
const oneOf = (list: readonly string[]): Check => (v) => list.includes(v)
const maybe = (c: Check): Check => (v, s) => v === undefined || c(v, s)
const each = (c: Check): Check => (v, s) => Array.isArray(v) && v.every((x) => c(x, s))
const shape = (fields: Record<string, Check>): Check => (v, s) => !!v && typeof v === 'object' && Object.entries(fields).every(([k, c]) => c(v[k], s))

/** The last date the calendar and forms accept. A slip like the year 9999 would draw thousands of paydays. */
export const lastDate = () => addDays(TODAY, 3 * 365)
const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && v >= TODAY && v <= lastDate()
const site: Check = (v, s) => ops.isSite(s, v)
const place: Check = (v, s) => v === 'camp' || site(v, s)
const workerId: Check = (v, s) => !!ops.person(s, v)
const item: Check = (v, s) => ops.items(s).includes(v)
const trade = oneOf(TRADES)
const rupees = num(0, 1e10), qty = num(0, 1e6), days = num(-60, 60)
/** Comes only with the records, never from a phone. */
const never: Check = (v) => v === undefined
const stock = maybe(shape({ have: qty, perDay: num(1, 1e6), days: num(0, 60) }))

const phone: Check = (v) => typeof v === 'string' && v.length <= 20 && /^[+\d\s()-]*$/.test(v)
const status = maybe(oneOf(['full', 'half', 'absent']))
const valid = shape({
  label: text,
  moves: each(shape({ workerId, from: place, to: site, as: trade, arrives: num(0, 1e4), cost: rupees })),
  transfers: each(shape({ item, from: site, to: site, qty, cost: rupees })),
  marks: maybe(each(shape({ workerId, present: yesNo, status, otHours: maybe(num(0, 12)) }))),
  reported: maybe(site),
  need: maybe(shape({ site, trade, more: num(-500, 500) })),
  delivery: maybe(shape({ site, item, days })),
  used: maybe(shape({ site, item, qty })),
  bought: maybe(shape({ site, item, qty, perDay: maybe(num(1, 1e6)), days: maybe(num(0, 60)) })),
  payment: maybe(shape({ id: (v, s) => ops.payments(s).some((p) => p.id === v), days })),
  billPaid: maybe(shape({ id: (v, s) => ops.payments(s).some((p) => p.id === v), amount: num(1, 1e10) })),
  bill: maybe(shape({ id: text, what: text, amount: num(-1e10, 1e10), inDays: num(0, 366), site: maybe(site) })),
  expense: maybe(shape({ site, kind: text, amount: rupees })),
  event: maybe(shape({ date, title: text, site: maybe(site) })),
  progress: maybe(shape({ site, done: num(0, 100) })),
  stop: maybe(shape({ site, why: text, days: num(0, 60) })),
  spot: maybe(shape({ site, at: validSpot })),
  work: maybe(shape({ site, text })),
  bank: maybe(shape({ amount: num(-1e10, 1e10) })),
  costs: maybe(shape({ travelShort: num(0, 1e5), travelLong: num(0, 1e5), tempoTrip: num(0, 1e6) })),
  advance: maybe(shape({ workerId, amount: num(1, 1e6) })),
  rates: maybe(shape(Object.fromEntries(TRADES.map((t) => [t, num(1, 1e5)])))),
  left: maybe(shape({ workerId })),
  hired: maybe(each(shape({ id: num(1, Number.MAX_SAFE_INTEGER), name: text, trade, place, present: yesNo, daysThisWeek: num(0, 7), phone: maybe(text), rate: maybe(num(100, 10000)), past: never }))),
  editSite: maybe(shape({
    id: site, name: maybe(text), project: maybe(text), finish: maybe((v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && v <= lastDate()),
    handedOver: maybe((v) => v === '' || (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v))),
    budget: maybe(num(1, 1e12)), need: maybe(shape(Object.fromEntries(TRADES.map((t) => [t, num(0, 500)])))),
  })),
  closed: maybe(shape({ site })),
  editWorker: maybe(shape({ id: workerId, name: maybe(text), trade: maybe(trade), phone: maybe(phone), rate: maybe((v) => v === 0 || (typeof v === 'number' && v >= 100 && v <= 10000)) })),
  material: maybe(shape({ id: (v) => /^m\d+$/.test(v), name: text, unit: text, removed: maybe(yesNo) })),
  contact: maybe(shape({ id: (v) => /^c\d+$/.test(v), name: text, phone: text, kind: oneOf(['supplier', 'trade']), items: maybe(each(text)), work: maybe(text), removed: maybe(yesNo) })),
  removed: maybe(shape({ workerId })),
  opened: maybe(shape({
    id: (v) => /^site[a-zA-Z0-9_-]+$/.test(v), name: text, marathi: text, project: text, today: text, stop: oneOf(STOPS.map(([name]) => name)), kind: oneOf(Object.keys(KIND_NAME)),
    railMin: num(0, 500), workDone: num(0, 100), planned: num(0, 99), finish: date, budget: num(1, 1e12), spent: rupees, received: rupees,
    spot: maybe(validSpot), started: never, history: never, photo: never,
    stages: each(each(text)), attendance: shape({ by: text, at: text }),
    need: shape(Object.fromEntries(TRADES.map((t) => [t, num(0, 500)]))), stock: (v, s) => !!v && typeof v === 'object' && Object.entries(v).every(([k, x]) => item(k, s) && stock(x, s)),
  })),
})

/**
 * The changes in order, with whatever can't count taken out and a note left in its place. If two people send the same
 * worker to different places, or send more material than a site has left, the first to arrive wins. If a new worker or
 * site is undone, what was recorded for it goes too.
 */
export function settle(list: ops.Entry[]): ops.Entry[] {
  // A new list at each step: ops remembers what it worked out for a list, so adding to one in place would mislead it.
  let out: ops.Entry[] = []
  for (const a of list) {
    if (!valid(a, out)) {
      const { id, by, at, label } = a
      if (text(label, out)) out = [...out, { id, by, at, label, moves: [], transfers: [], lost: 'Not counted: the site or worker it was for is no longer here' }]
      continue
    }
    const staleMoves = a.moves.filter((m) => {
      const w = ops.person(out, m.workerId)
      return !ops.isIn(out, w) || ops.whereIs(out, w) !== m.from
    })
    // Guard stock transfers so concurrent requests can never push a site below zero.
    const taken = new Map<string, number>()
    const keptTransfers: ops.Transfer[] = []
    const staleTransfers: ops.Transfer[] = []
    for (const t of a.transfers) {
      const key = `${t.from}:${t.item}`
      const have = (ops.stockAt(out, t.from, t.item)?.have ?? 0) - (taken.get(key) ?? 0)
      // What another site holds is not something a supervisor is told, so the server's word is taken.
      if (t.qty > have && !ops.site(out, t.from).hidden) {
        staleTransfers.push(t)
      } else {
        keptTransfers.push(t)
        taken.set(key, (taken.get(key) ?? 0) + t.qty)
      }
    }
    const notes: string[] = []
    if (staleMoves.length) notes.push(`Not done for ${ops.listOf(staleMoves.map((m) => ops.firstName(out, m.workerId)))}: already sent elsewhere or absent`)
    if (staleTransfers.length) notes.push(`Not sent (${staleTransfers.map((t) => `${ops.qty(t.qty, t.item)} ${t.item}`).join(', ')}): not enough stock left`)
    // Guard bill settlements so concurrent payments cannot exceed the remaining unpaid balance.
    let billPaid = a.billPaid
    if (billPaid) {
      const remain = Math.abs(ops.payments(out).find((p) => p.id === billPaid!.id)?.amount ?? 0)
      if (remain <= 0) {
        notes.push('Payment not counted: already settled')
        billPaid = undefined
      } else if (billPaid.amount > remain) {
        notes.push(`Payment capped to remaining ${ops.rupees(remain)}`)
        billPaid = { ...billPaid, amount: remain }
      }
    }
    // A material added elsewhere has to be named here before it can be shown.
    if (a.material) nameMaterial(a.material)
    out = [...out, { ...a, billPaid, moves: a.moves.filter((m) => !staleMoves.includes(m)), transfers: keptTransfers, lost: notes.length ? notes.join('. ') : undefined }]
  }
  return out
}
