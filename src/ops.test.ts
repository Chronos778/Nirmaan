import { expect, test } from 'vitest'
import { HOLIDAYS, ITEMS, SITES, STOPS, TODAY, WORKERS } from './data'
import { exportAttendanceCsv, exportPayrollCsv, validateScenarioJson } from './dataio'
import { calendar, withTrucksGrouped } from './events'
import { addDays, addMonths, daysBetween, monthGrid, weekday } from './dates'
import { pins } from './LineMap'
import * as ops from './ops'
import { settle } from './settle'
import { fromStation, nearestStation, readPlaces, readSpot } from './spot'

const total = (s: ops.State) => ops.places(s).reduce((n, p) => n + ops.headcount(s, p), 0)
const id = (n: string) => WORKERS.find((w) => w.name === n)!.id
const show = (d: ops.Decision) => (d.kind === 'cash' ? `cash ${d.short}` : `${d.kind} ${d.site} ${d.short}`)

test('sample has 104 uniquely named workers, 100 of them in', () => {
  expect(new Set(WORKERS.map((w) => w.name)).size).toBe(104)
  expect(total([])).toBe(100)
})

test('opening decisions, costliest first', () => {
  expect(ops.decisions([]).map(show)).toEqual(['gap virar 2', 'gap palghar 1', 'stock saphale 30'])
})

test('suggestion fills the gap without opening another, and keeps headcount', () => {
  const ids = ops.suggest([], 'virar', 'bar')
  expect(ids).toEqual([id('Rakesh Nonia'), id('Raju Besra')])
  const after = ops.withMoves([], 'virar', 'bar', ids)
  expect(ops.cell(after, 'virar', 'bar').short).toBe(0)
  expect(ops.cell(after, 'palghar', 'bar').short).toBe(0)
  expect(total(after)).toBe(100)
  // two long trips at 150, plus helper paid at bar bender rate (850 - 600)
  expect(ops.actionCost(after[0])).toBe(550)
})

test('taking someone a site needs opens a gap there', () => {
  const after = ops.withMoves([], 'virar', 'bar', [id('Montu Sheikh')])
  expect(ops.siteDecisions(after, 'boisar')).toHaveLength(1)
  expect(ops.consequences([], after).some((c) => c.bad && c.text.startsWith('Boisar will be 1 bar bender short'))).toBe(true)
})

test('one person: role, effect and cost', () => {
  const raju = ops.tryMove([], id('Raju Besra'), 'virar')
  expect([raju.as, raju.fills, raju.leavesShort, raju.move.cost]).toEqual(['bar', true, 0, 400])
  const montu = ops.tryMove([], id('Montu Sheikh'), 'virar')
  expect([montu.fills, montu.leavesShort]).toEqual([true, 1])
})

test('someone already sent can be sent on, after that trip and without paying the better rate twice', () => {
  const raju = id('Raju Besra')
  const first = ops.withMoves([], 'virar', 'bar', [raju])
  // Virar needs him now, so nobody else is offered him.
  expect(ops.canMove(first, ops.person(first, raju))).toBe(true)
  expect(ops.candidates(ops.withNeed(first, 'boisar', 'bar', 1), 'boisar', 'bar', []).find((c) => c.worker.id === raju)!.leavesShort).toBeGreaterThan(0)
  const on = ops.tryMove(ops.withNeed(first, 'boisar', 'bar', 1), raju, 'boisar')
  expect([on.move.from, on.as, on.leavesShort]).toEqual(['virar', 'bar', 1])
  expect(on.move.arrives).toBe(first[0].moves[0].arrives + 25 + 48)
  expect(on.move.cost).toBe(150)
  expect(ops.whereIs(on.after, ops.person([], raju))).toBe('boisar')
  expect(total(on.after)).toBe(100)
})

test('a suggestion never arrives after the work it is for', () => {
  // Bar benders sent on from Dahanu twice would reach Virar after the noon cut-off.
  let s: ops.State = ops.withAttendance([], 'dahanu', {})
  for (const place of ['dahanu', 'virar', 'dahanu'] as const) s = ops.withMoves(s, place, 'bar', [id('Rakesh Nonia')])
  expect(ops.candidates(s, 'virar', 'bar', []).find((c) => c.worker.id === id('Rakesh Nonia'))!.move.arrives).toBeGreaterThan(12 * 60)
  expect(ops.suggest(s, 'virar', 'bar')).not.toContain(id('Rakesh Nonia'))
})

test('a site that has not reported lends nobody until it does', () => {
  const devji = ops.person([], id('Devji Machhi'))
  expect(ops.canMove([], devji)).toBe(false)
  const after = ops.withAttendance([], 'dahanu', { [id('Tejas Churi')]: false })
  expect(ops.canMove(after, devji)).toBe(true)
  expect(after[0].label).toBe('Dahanu attendance, 11 of 12 in')
  expect(ops.siteDecisions(after, 'dahanu').map(show)).toEqual(['gap dahanu 1'])
  // absent worker loses one day at 950
  expect(ops.weeklyWages([]) - ops.weeklyWages(after)).toBe(950)
})

test('marking someone absent twice counts once, and undo restores', () => {
  const a = ops.withMark([], id('Birju Prasad'), false)
  expect(ops.weeklyWages(ops.withMark(a, id('Birju Prasad'), false))).toBe(ops.weeklyWages(a))
  expect(ops.weeklyWages(a.slice(0, -1))).toBe(ops.weeklyWages([]))
})

test('stock comes from a site that can spare it, and cash includes the trip', () => {
  const from = ops.stockSource([], 'saphale', 'cement')
  const after = ops.withStock([], from.id, 'saphale', 'cement', 30)
  expect(ops.stockAt(after, 'saphale', 'cement')!.short).toBe(0)
  expect(ops.stockAt(after, from.id, 'cement')!.short).toBe(0)
  expect(ops.cashbook([]).lowest.balance - ops.cashbook(after).lowest.balance).toBe(1200)
})

test('stock is short exactly when it runs out before the truck', () => {
  const states = [[], ops.withDelay([], 'virar', 'cement', 2), ops.withUse([], 'boisar', 'steel', 6000)]
  for (const s of states) for (const x of SITES) for (const i of ITEMS) {
    const k = ops.stockAt(s, x.id, i)
    if (k) expect(k.short > 0).toBe(k.lasts < k.days - 1e-9)
  }
  expect(ops.stockAt(states[1], 'virar', 'cement')!.short).toBe(40)
  expect(ops.stockAt(states[1], 'virar', 'cement')!.truck).toBe('Thursday')
})

test('a late client payment is harmless until a bill or a payday falls before it', () => {
  expect(ops.decisions(ops.withLatePayment([], 'school', 2)).some((d) => d.kind === 'cash')).toBe(false)
  // Four days later is after Saturday's wages: 25,400 in the bank against 4,97,700.
  const late = ops.withLatePayment([], 'school', 4)
  expect(ops.decisions(late)[0]).toEqual({ kind: 'cash', day: 'Sat 2', short: 472300 })
  expect(ops.consequences([], late).some((c) => c.bad && c.text === 'Cash runs out: ₹4,72,300 short on Sat 2')).toBe(true)
  // Arriving the same Saturday is too late to pay that day's wages with.
  expect(ops.cashbook(ops.withLatePayment([], 'school', 3)).lowest).toMatchObject({ day: 'Sat 2', balance: -472300 })
  const broke = ops.withExpense([], 'virar', 'Repair', 40000)
  expect(ops.decisions(broke)[0]).toMatchObject({ kind: 'cash', day: 'Tue 29' })
  const fix = ops.billToDelay(broke)!
  expect(fix.bill.id).toBe('hire')
  expect(ops.cashbook(fix.after).lowest.balance).toBeGreaterThanOrEqual(0)
})

test('the forecast counts every payday up to the last payment, and never offers to delay wages', () => {
  const paydays = (s: ops.State) => ops.cashbook(s).rows.filter((r) => r.id.startsWith('wages')).map((r) => r.inDays)
  expect(paydays([])).toEqual([0, 7])
  expect(paydays(ops.withLatePayment([], 'school', 14))).toEqual([0, 7, 14])
  expect(paydays(ops.withBill([], 'Crane', -1000, 21))).toEqual([0, 7, 14, 21])
  // Someone absent today still works next week, and someone hired today costs a full one.
  const next = (s: ops.State) => ops.cashbook(s).rows.find((r) => r.id === 'wages1')!.amount
  expect(next(ops.withMark([], id('Birju Prasad'), false))).toBe(next([]))
  expect(next(ops.withHire([], 'Test Person', 'helper', 'camp')) - next([])).toBe(-3600)
  expect(ops.billToDelay(ops.withLatePayment([], 'school', 4))).toBe(null)
})

test('the warning names the first day the money runs out, not the lowest day weeks later', () => {
  // A crane bill empties the bank on Tuesday. A payment a month away brings three more paydays into view.
  const s = ops.withBill(ops.withBill([], 'Crane repair', -40000, 2), 'Stage payment', 900000, 31, 'virar')
  expect(ops.cashbook(s).lowest.day).toBe('Sat 23 Jan')
  expect(ops.decisions(s)[0]).toEqual({ kind: 'cash', day: 'Tue 29', short: 14600 })
  expect(ops.consequences([], s).at(-1)).toEqual({ text: 'Cash runs out: ₹14,600 short on Tue 29, ₹13,55,400 by Sat 23 Jan', bad: true })
  // Moving one bill past Wednesday's school payment still solves Tuesday.
  const fix = ops.billToDelay(s)!
  expect([fix.bill.what, ops.dateLabel(fix.until)]).toEqual(['Crane repair', 'Thu 31'])
  expect(ops.cashbook(fix.after).first!.day).toBe('Sat 9 Jan')
})

test("a day's pay belongs to the project where the person works", () => {
  const cost = (s: ops.State, p: 'virar' | 'palghar') => ops.project(s, p).today
  expect(cost([], 'virar')).toBe(ops.wagesAt([], 'virar'))
  const crew = WORKERS.filter((w) => w.place === 'virar')
  const nobody = ops.withAttendance([], 'virar', Object.fromEntries(crew.map((w) => [w.id, false])))
  expect(cost(nobody, 'virar')).toBe(0)
  expect(ops.project([], 'virar').spent - ops.project(nobody, 'virar').spent).toBe(21650)
  // Rakesh takes his 850 from Palghar to Virar, plus 150 for the train.
  const moved = ops.withMoves([], 'virar', 'bar', [id('Rakesh Nonia')])
  expect(cost([], 'palghar') - cost(moved, 'palghar')).toBe(850)
  expect(cost(moved, 'virar') - cost([], 'virar')).toBe(1000)
})

test('every rupee added today is on one project or at the camp, and matches the cash', () => {
  let s: ops.State = ops.withMoves([], 'virar', 'bar', ops.suggest([], 'virar', 'bar'))
  s = ops.withMoves(ops.withNeed(s, 'boisar', 'bar', 1), 'boisar', 'bar', [id('Raju Besra')])
  s = ops.withStock(s, 'virar', 'saphale', 'cement', 30)
  s = ops.withExpense(s, 'boisar', 'Tools', 5000)
  const pay = (list: typeof WORKERS) => list.reduce((n, w) => n + { mason: 900, bar: 850, carpenter: 900, electrician: 950, plumber: 900, helper: 600 }[w.trade], 0)
  const here = WORKERS.filter((w) => ops.isIn(s, w))
  const projects = ops.sites(s).reduce((n, x) => n + ops.project(s, x.id).today, 0)
  const camp = pay(here.filter((w) => ops.whereIs(s, w) === 'camp'))
  const extra = s.reduce((n, a) => n + ops.actionCost(a), 0)
  expect(projects + camp).toBe(pay(here) + extra)
  expect(ops.cashToday([]) - ops.cashToday(s)).toBe(extra)
})

test('a stopped site needs nobody, uses nothing, frees its crew and finishes later', () => {
  const rain = ops.withStop([], 'virar', 'Rain', 3)
  expect(rain[0].label).toBe('Virar stopped for 3 days, rain')
  expect(ops.siteDecisions(rain, 'virar')).toEqual([])
  expect(ops.headcount(rain, 'virar')).toBe(27)
  expect(ops.wagesAt(rain, 'virar')).toBe(ops.wagesAt([], 'virar'))
  // Three days without work outlast the two until the truck, so all 140 bags can be lent.
  expect(ops.stockAt(rain, 'virar', 'cement')).toMatchObject({ have: 140, short: 0, extra: 140 })
  expect(ops.finishDate(rain, 'virar').late! - ops.finishDate([], 'virar').late!).toBe(3)
  // A mason from Virar can now go anywhere without leaving a gap.
  expect(ops.tryMove(rain, id('Ramesh Yadav'), 'palghar')).toMatchObject({ fills: true, leavesShort: 0 })
  expect(ops.consequences([], rain)[0]).toEqual({ text: 'Virar stops for 3 days. Its 27 people are paid for today and free to send', bad: true })
  expect(calendar(rain).find((e) => e.key === 'virar-restart')!.date).toBe('2026-12-30')
  const back = ops.withStop(rain, 'virar', 'Rain', 0)
  expect(ops.siteDecisions(back, 'virar').map(show)).toEqual(['gap virar 2'])
  expect(ops.finishDate(back, 'virar')).toEqual(ops.finishDate([], 'virar'))
})

const umroli = (s: ops.State) => ops.withSite(s, {
  name: 'Umroli flats', kind: 'flats', project: 'Flats', stop: 'Umroli', railMin: 42, budget: 5000000, finish: '2027-06-30',
  need: { mason: 2, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 1 }, stock: { cement: { have: 0, perDay: 10, days: 2 } },
})

test('a new site joins every calculation at once', () => {
  const s = umroli([])
  const at = s[0].opened!.id
  expect(ops.places(s)).toEqual(['virar', 'saphale', 'palghar', 'camp', at, 'boisar', 'dahanu'])
  expect(ops.siteDecisions(s, at).map((d) => d.short)).toEqual([2, 1, 20])
  const told = ops.consequences([], s)
  expect(told.map((c) => c.text)).toContain('Umroli flats will be 2 masons short. Setting up will go slower.')
  // The two free masons and the free helper are at the camp, six minutes away.
  const fixed = ops.fixAll(s, at)!
  expect(fixed.after.at(-1)!.moves.every((m) => m.from === 'camp' && m.cost === 100)).toBe(true)
  expect(ops.siteDecisions(fixed.after, at)).toEqual([])
  expect(ops.project(fixed.after, at).today).toBe(900 + 900 + 600 + 300 + 1200)
  expect(ops.finishDate(ops.withProgress(s, at, 5), at).likely).toBe('2027-06-30')
  expect(calendar(s).some((e) => e.kind === 'finish' && e.title === 'Umroli flats handover')).toBe(true)
  expect(total(fixed.after)).toBe(100)
})

test('a new site can open at any station, beside what is there and with its name clear of the others', () => {
  for (const [stop, railMin] of STOPS) {
    let s = umroli([])
    for (const name of ['Primary health centre 02', 'Primary health centre 03']) s = ops.withSite(s, { ...s[0].opened!, name, stop, railMin })
    const all = [...pins(s)].filter(([p]) => p !== 'camp').map(([p, spot]) => ({ ...spot, up: spot.y + spot.name, letters: ops.placeName(s, p).length }))
    expect(all).toHaveLength(8)
    for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) {
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(20)
      expect(Math.abs(a.x - b.x) > (a.letters + b.letters) * 5.5 || Math.abs(a.up - b.up) >= 20).toBe(true)
    }
  }
})

test('an unplanned bill and an early client payment reach the cash and the project', () => {
  const bill = ops.withBill([], 'Crane repair', -40000, 3, 'boisar')
  expect(bill[0].label).toBe('Crane repair, ₹40,000 to pay Tue 29')
  expect(ops.cashbook(bill).lowest).toMatchObject({ day: 'Tue 29', balance: -14600 })
  expect(ops.project(bill, 'boisar').spent - ops.project([], 'boisar').spent).toBe(40000)
  const later = ops.withLatePayment(bill, bill[0].bill!.id, 2)
  expect(ops.cashbook(later).lowest.balance).toBe(25400)
  const paid = ops.withBill([], 'Stage payment', 300000, 0, 'saphale')
  expect(ops.cashToday(paid) - ops.cashToday([])).toBe(300000)
  expect(ops.project([], 'saphale').ownMoney - ops.project(paid, 'saphale').ownMoney).toBe(300000)
  // Promised money is not in hand yet.
  expect(ops.project(ops.withBill([], 'Stage payment', 300000, 1, 'saphale'), 'saphale').received).toBe(5200000)
  expect(ops.withLatePayment([], 'school', -4)[0].label).toBe('School bill paid moved 4 days earlier')
  expect(ops.cashToday(ops.withLatePayment([], 'school', -4))).toBe(299400 + 650000)
})

test('material that arrives, or a truck that comes early, ends a shortage', () => {
  const bought = ops.withBought([], 'saphale', 'cement', 30, 12000)
  expect(ops.stockAt(bought, 'saphale', 'cement')!.short).toBe(0)
  expect(ops.cashToday([]) - ops.cashToday(bought)).toBe(12000)
  expect(ops.project(bought, 'saphale').today - ops.project([], 'saphale').today).toBe(12000)
  expect(ops.cashToday(ops.withBought([], 'saphale', 'cement', 30, 0))).toBe(ops.cashToday([]))
  const early = ops.withDelay([], 'saphale', 'cement', -1)
  expect(early[0].label).toBe('Cement for Saphale 1 day early')
  expect(ops.stockAt(early, 'saphale', 'cement')!.short).toBe(0)
})

test('changes from several phones: first to arrive wins, and nothing is dropped without a note', () => {
  let n = 0
  const from = (by: string, s: ops.State): ops.Entry => ({ ...s.at(-1)!, id: `${++n}`, by, at: n })
  const rakesh = id('Rakesh Nonia')
  // Both saw Rakesh at Palghar. The office got there first.
  const office = from('Office', ops.withMoves([], 'virar', 'bar', [rakesh]))
  const phone = from('Ganesh', ops.withMoves([], 'boisar', 'bar', [rakesh, id('Subhash Mondal')]))
  const both = settle([office, phone])
  expect(ops.whereIs(both, ops.person(both, rakesh))).toBe('virar')
  expect(both[1].moves.map((m) => m.workerId)).toEqual([id('Subhash Mondal')])
  expect(both[1].lost).toContain('Rakesh')
  expect(both[0].lost).toBe(undefined)
  // Sending him on from where he really is still works.
  expect(settle([office, from('Ganesh', ops.withMoves([office], 'boisar', 'bar', [rakesh]))])[1].lost).toBe(undefined)

  // Undoing a new site takes its records with it, but leaves a line in the list.
  const open = from('Office', umroli([]))
  const spent = from('Ganesh', ops.withExpense([open], open.opened!.id, 'Tools', 900))
  expect(ops.cashToday(settle([open, spent]))).toBe(ops.cashToday([]) - 900)
  const undone = settle([spent])
  expect(ops.cashToday(undone)).toBe(ops.cashToday([]))
  expect(undone[0]).toMatchObject({ label: spent.label, lost: expect.stringContaining('no longer here') })
})

test('a change this app could not have written never reaches a calculation', () => {
  const base = { id: 'x', by: 'x', at: 1, label: 'x', moves: [], transfers: [] }
  const bad = [
    { ...base, expense: { site: 'virar', kind: 'Tools', amount: '5000' } }, { ...base, expense: { site: 'virar', kind: 'Tools' } },
    { ...base, bill: { id: 'b', what: 'b', amount: -1, inDays: 1e9 } }, { ...base, event: { date: '9999-01-01', title: 'x' } },
    { ...base, moves: [{ workerId: 9999, from: 'camp', to: 'virar', as: 'bar', arrives: 600, cost: 0 }] }, { ...base, opened: { id: 'site1' } },
    { ...base, delivery: { site: 'virar', item: 'gold', days: 1 } }, { ...base, label: { evil: true } }, { ...base, moves: undefined },
    { ...base, opened: { ...umroli([])[0].opened, stop: 'Nowhere' } }, { ...base, opened: { ...umroli([])[0].opened, history: 5 } },
    { ...base, spot: { site: 'virar', at: [72.8, 19.46] } }, { ...base, opened: { ...umroli([])[0].opened, spot: ['bad', 72.8] } },
    { ...base, spot: { site: 'virar', at: [19.46] } }, { ...base, spot: { site: 'virar', at: [192.8, 19.46] } }, { ...base, hired: [{ ...WORKERS[0], id: 9999, past: 5 }] },
  ] as unknown as ops.Entry[]
  const s = settle(bad)
  expect(s).toHaveLength(bad.length - 1)
  expect(s.every((a) => a.lost)).toBe(true)
  expect(ops.consequences([], s)).toEqual([])
  expect(calendar(s)).toEqual(calendar([]))
})

test('everything the app writes is accepted when it comes back', () => {
  let s: ops.State = umroli([])
  const at = s[0].opened!.id
  s = ops.withHire(s, 'Test Person', 'mason', at)
  s = ops.withMoves(s, at, 'mason', [id('Madan Biswas')])
  s = ops.withStock(s, 'boisar', at, 'cement', 20)
  s = ops.withAttendance(s, 'dahanu', { [id('Tejas Churi')]: false })
  s = ops.withNeed(s, at, 'helper', -1)
  s = ops.withDelay(s, 'virar', 'steel', -2)
  s = ops.withUse(s, 'virar', 'blocks', 300)
  s = ops.withBought(s, at, 'cement', 40, 9000)
  s = ops.withLatePayment(s, 'hire', 3)
  s = ops.withBill(s, 'Crane repair', -40000, 3, at)
  s = ops.withLatePayment(s, s.at(-1)!.bill!.id, 1)
  s = ops.withExpense(s, at, 'Tools', 500)
  s = ops.withEvent(s, '2027-01-12', 'Client visit')
  s = ops.withProgress(s, 'virar', 50)
  s = ops.withStop(s, 'virar', 'No power', 2)
  s = ops.withSpot(s, at, [19.76, 72.75])
  const sent = JSON.parse(JSON.stringify(s.map((a, i) => ({ ...a, id: `${i}`, by: 'x', at: i }))))
  expect(settle(sent).filter((a) => a.lost)).toEqual([])
  expect(ops.cashbook(settle(sent))).toEqual(ops.cashbook(s))
})

test('expenses reach both the project and the cash', () => {
  const after = ops.withExpense([], 'boisar', 'Tools', 5000)
  expect(ops.project(after, 'boisar').spent - ops.project([], 'boisar').spent).toBe(5000)
  expect(ops.cashbook([]).lowest.balance - ops.cashbook(after).lowest.balance).toBe(5000)
})

test('more people needed, and a new worker who fills it', () => {
  const need = ops.withNeed([], 'boisar', 'mason', 1)
  expect(need[0].label).toBe('Boisar needs 1 more mason')
  expect(ops.cell(need, 'boisar', 'mason').short).toBe(1)
  const hired = ops.withHire(need, 'Test Person', 'mason', 'boisar')
  expect(ops.cell(hired, 'boisar', 'mason').short).toBe(0)
  expect(ops.weeklyWages(hired) - ops.weeklyWages(need)).toBe(900)
})

test('small sums are in rupees, and days more than a week away name the month', () => {
  expect([1100, 100000, 12500000].map(ops.crore)).toEqual(['₹1,100', '₹1.0 lakh', '₹1.25 cr'])
  expect([0, 7, 8, 31].map(ops.dateLabel)).toEqual(['Today', 'Sat 2', 'Sun 3 Jan', 'Tue 26 Jan'])
})

test('nothing changed means no consequences', () => {
  expect(ops.consequences([], [])).toEqual([])
})

test('dates: weekdays, leap years, month ends and square month grids', () => {
  expect(weekday(TODAY)).toBe(5)
  expect(weekday('2027-01-26')).toBe(1)
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addMonths('2026-12', 1)).toBe('2027-01')
  expect(daysBetween('2026-12-26', '2027-06-30')).toBe(186)
  for (let m = '2026-12', i = 0; i < 24; i++, m = addMonths(m, 1)) {
    const g = monthGrid(m)
    expect(g.length % 7).toBe(0)
    expect(weekday(g[0])).toBe(0)
    expect(g.filter((d) => d.startsWith(m)).length).toBe(daysBetween(`${m}-01`, `${addMonths(m, 1)}-01`))
  }
})

test('stages come in order, before handover, and never on a Sunday or holiday', () => {
  const holidays = new Set(HOLIDAYS.map(([d]) => d))
  for (const s of SITES) {
    const all = [...s.stages.map(([d]) => d), s.finish]
    expect(all).toEqual([...all].sort())
    for (const d of all) { expect(weekday(d)).not.toBe(6); expect(holidays.has(d)).toBe(false) }
  }
})

test('finish forecast follows progress', () => {
  const virar = ops.finishDate([], 'virar')
  expect(virar.late).toBeGreaterThan(0)
  // exactly on plan means exactly on the handover date
  expect(ops.finishDate(ops.withProgress([], 'virar', 52), 'virar').late).toBe(0)
  expect(ops.finishDate(ops.withProgress([], 'virar', 60), 'virar').late).toBeLessThan(0)
  expect(ops.finishDate(ops.withProgress([], 'virar', 100), 'virar').finished).toBe(true)
  expect(ops.finishDate(ops.withProgress([], 'virar', 0), 'virar').likely).toBe(null)
  expect(ops.consequences([], ops.withProgress([], 'virar', 52)).some((c) => !c.bad && c.text.includes('30 Jun 2027, on time'))).toBe(true)
})

test('calendar moves with late trucks, late payments and added dates', () => {
  const find = (s: ops.State, key: string) => calendar(s).find((e) => e.key === key)!
  expect(find([], 'virar-cement').date).toBe('2026-12-29')
  expect(find(ops.withDelay([], 'virar', 'cement', 1), 'virar-cement').date).toBe('2026-12-30')
  expect(find(ops.withLatePayment([], 'school', 5), 'school').date).toBe('2027-01-04')
  const noted = ops.withEvent([], '2027-01-12', 'Client visit', 'boisar')
  expect(calendar(noted).find((e) => e.kind === 'note')).toMatchObject({ date: '2027-01-12', title: 'Client visit', sub: 'Boisar' })
  const all = calendar([])
  expect(new Set(all.map((e) => e.key)).size).toBe(all.length)
  expect(all.filter((e) => e.kind === 'finish')).toHaveLength(SITES.length)
  expect(all.filter((e) => e.kind === 'wages').every((e) => weekday(e.date) === 5)).toBe(true)
  expect(withTrucksGrouped(all).filter((e) => e.date === '2026-12-29' && e.kind === 'truck')).toHaveLength(1)
})

test('a site timeline runs from its first month to handover without going backwards', () => {
  for (const s of SITES) {
    const t = ops.timeline([], s.id), now = t.findIndex((p) => p.when === 'now')
    expect(t[now]).toMatchObject({ built: s.workDone, planned: s.planned })
    for (const k of ['date', 'built', 'spent', 'planned'] as const) t.slice(1).forEach((p, i) => expect(p[k] >= t[i][k], `${s.id} ${k} ${p.date}`).toBe(true))
    expect(t.at(-1)).toMatchObject({ when: 'next', what: 'Handover', built: 100, date: ops.finishDate([], s.id).likely, due: s.finish })
    expect(t.at(-1)!.spent - s.budget).toBeCloseTo(ops.project([], s.id).overBudget)
    expect(s.history!.map((m) => m.month)[0]).toBe(s.started!.slice(0, 7))
  }
  // Nobody is counted at two sites: no month needs more people than the company has.
  for (const m of new Set(SITES.flatMap((s) => s.history!.map((h) => h.month)))) {
    expect(SITES.flatMap((s) => s.history!.filter((h) => h.month === m).flatMap((h) => Object.values(h.crew))).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(WORKERS.length)
  }
})

test('the timeline follows what is reported and copes with new and finished sites', () => {
  const end = (s: ops.State) => ops.timeline(s, 'virar').at(-1)!
  expect(end(ops.withStop([], 'virar', 'Rain', 3)).date > end([]).date).toBe(true)
  expect(ops.timeline(ops.withProgress([], 'virar', 100), 'virar').at(-1)!.when).toBe('now')
  const opened = ops.withSite([], { name: 'Umroli', kind: 'flats', project: 'Flats', railMin: 42, stop: 'Umroli', need: SITES[0].need, finish: '2027-06-30', budget: 5000000, stock: {} })
  const id = opened[0].opened!.id
  expect(ops.timeline(opened, id).map((p) => p.when)).toEqual(['now'])
  expect(ops.timeline(ops.withProgress(opened, id, 10), id).at(-1)).toMatchObject({ what: 'Handover', built: 100 })
})

test('a real place lands where it belongs on the close-up map', () => {
  // Stations as OpenStreetMap has them.
  const known = { Virar: [19.45531, 72.81182], Saphale: [19.57713, 72.82188], Palghar: [19.69789, 72.77189], Boisar: [19.79849, 72.76145], Vangaon: [19.88299, 72.76317], Dahanu: [19.99152, 72.74341] } as const
  for (const [name, [lat, lng]] of Object.entries(known)) expect(fromStation([lat, lng], name).text).toBe(`At ${name} station`)
  expect(fromStation([19.69789, 72.77189], 'Boisar').text).toBe('11.2 km south of Boisar station')
  for (const s of SITES) { expect(fromStation(s.spot!, s.name).km).toBeLessThan(5); expect(nearestStation(s.spot!)).toBe(s.name) }
})

test('a spot is read from whatever people paste out of Google Maps', () => {
  for (const t of ['19.45844, 72.79784', ' (19.458440, 72.797840) ', 'https://www.google.com/maps/@19.45844,72.79784,17z', 'https://maps.google.com/?q=19.45844%2C72.79784&z=17',
    'https://www.google.com/maps/place/Site/@19.4,72.7,14z/data=!4m6!3m5!8m2!3d19.45844!4d72.79784!16s']) expect(readSpot(t), t).toEqual({ spot: [19.45844, 72.79784] })
  expect(readSpot(' ')).toEqual({})
  expect(readSpot('https://maps.app.goo.gl/AbC123').problem).toContain('short link')
  expect(readSpot('near the temple').problem).toContain('two numbers')
  expect(readSpot('72.79784, 19.45844').problem).toContain('Check the numbers')
})

test('the last spot set for a site is the one that counts', () => {
  expect(ops.spotOf([], 'virar')).toEqual(SITES[0].spot)
  expect(ops.spotOf(ops.withSpot(ops.withSpot([], 'virar', [19.46, 72.8]), 'virar', [19.47, 72.81]), 'virar')).toEqual([19.47, 72.81])
  const opened = umroli([]), id = opened[0].opened!.id
  expect(ops.spotOf(opened, id)).toBeUndefined()
  expect(ops.spotOf(ops.withSpot(opened, id, [19.76, 72.75]), id)).toEqual([19.76, 72.75])
})

test('a pin on a new site travels with it, and its later edits disappear if the site is undone', () => {
  const state = ops.withSite([], { ...umroli([])[0].opened!, spot: [19.76, 72.75] })
  const id = state[0].opened!.id
  const sent = ops.withSpot(state, id, [19.46, 72.8]).map((a, i) => ({ ...a, id: String(i), by: 'Office', at: i }))
  expect(ops.spotOf(settle(sent), id)).toEqual([19.46, 72.8])
  expect(ops.spotOf(settle(sent.slice(0, 1)), id)).toEqual([19.76, 72.75])
  const undone = settle(sent.slice(1))
  expect(undone[0].lost).toContain('no longer here')
  expect(ops.sites(undone)).toEqual(SITES)
})

test('moving a pin to another station updates the railway and undo restores it', () => {
  const opened = umroli([]), id = opened[0].opened!.id
  const changed = ops.withSpot(opened, id, [19.46, 72.8])
  expect(ops.site(changed, id)).toMatchObject({ stop: 'Virar', railMin: 0, spot: [19.46, 72.8] })
  expect(pins(changed).get(id)!.x).toBeLessThan(pins(changed).get('saphale')!.x)
  expect(ops.site(changed.slice(0, -1), id)).toMatchObject({ stop: 'Umroli', railMin: 42 })
  expect(ops.spotOf(opened, id)).toBeUndefined()
})

test('pins accept whole numbers and directions links without guessing from stray text', () => {
  expect(readSpot('20, 73').spot).toEqual([20, 73])
  expect(readSpot('https://www.google.com/maps/dir/?api=1&origin=19.4,72.6&destination=19.46%2C72.8').spot).toEqual([19.46, 72.8])
  for (const t of ['119.46, 72.8', '19.46, 272.8', '19.4,72.8 garbage', '19.4,72.8,5', '19,']) expect(readSpot(t).problem).toBeTruthy()
})

test('an attendance record adds up over all past projects, and a new worker has none', () => {
  const job = { name: 'x', kind: 'flats', from: '2025-01', to: '2025-06' } as const
  expect(ops.record({ ...WORKERS[0], past: [{ ...job, days: 100, came: 90 }, { ...job, days: 300, came: 210 }] })).toEqual({ days: 400, came: 300, pct: 75 })
  expect(ops.record(ops.everyone(ops.withHire([], 'New Person', 'mason', 'camp')).at(-1)!)).toBe(null)
  expect(ops.record({ ...WORKERS[0], past: [] })).toBeNull()
  for (const p of WORKERS.flatMap((w) => w.past!)) expect(p.days > 0 && p.came >= 0 && p.came <= p.days && p.from < p.to && p.to < TODAY).toBe(true)
})

test('fix all sends nobody twice, opens no new gap and undoes in one step', () => {
  let busy: ops.State = []
  for (const t of ['mason', 'carpenter', 'electrician', 'helper'] as const) busy = ops.withNeed(busy, 'virar', t, 2)
  busy = ops.withDelay(busy, 'virar', 'cement', 1)
  const others = (s: ops.State) => SITES.filter((x) => x.id !== 'virar').map((x) => ops.siteDecisions(s, x.id).map(show).join())
  const plan = ops.fixAll(busy, 'virar')!
  expect(plan.after).toHaveLength(busy.length + 1)
  const ids = plan.after.at(-1)!.moves.map((m) => m.workerId)
  expect(new Set(ids).size).toBe(ids.length)
  expect(others(plan.after)).toEqual(others(busy))
  expect(ops.siteDecisions(plan.after, 'virar').length).toBeLessThan(ops.siteDecisions(busy, 'virar').length)
  expect(plan.cost).toBe(ops.cashToday(busy) - ops.cashToday(plan.after))
  expect(total(plan.after)).toBe(total(busy))
  expect(ops.fixAll([], 'boisar')).toBe(null)
})

test('half-day attendance and overtime adjust wages accurately', () => {
  const ramesh = id('Ramesh Yadav') // mason, ₹900/day
  const half = ops.withMarkDetail([], ramesh, 'half', 0)
  expect(ops.isIn(half, ops.person(half, ramesh))).toBe(true)
  expect(ops.statusOf(half, ops.person(half, ramesh))).toBe('half')
  expect(ops.weeklyWages([]) - ops.weeklyWages(half)).toBe(450)
  expect(ops.wagesAt([], 'virar') - ops.wagesAt(half, 'virar')).toBe(450)

  const ot = ops.withMarkDetail([], ramesh, 'full', 2) // 2h * (900/8) * 1.5 = 337.5 -> 338
  expect(ops.otPay([], 'mason', 2)).toBe(338)
  expect(ops.weeklyWages(ot) - ops.weeklyWages([])).toBe(338)
  expect(ops.wagesAt(ot, 'virar') - ops.wagesAt([], 'virar')).toBe(338)
})

test('partial and full bill settlement updates cash today and remaining schedule', () => {
  const partial = ops.withBillPaid([], 'school', 200000)
  expect(ops.cashToday(partial) - ops.cashToday([])).toBe(200000)
  expect(ops.payments(partial).find((p) => p.id === 'school')!.amount).toBe(450000)
  const full = ops.withBillPaid(partial, 'school', 450000)
  expect(ops.cashToday(full) - ops.cashToday([])).toBe(650000)
  expect(ops.payments(full).find((p) => p.id === 'school')).toBeUndefined()
})

test('concurrent stock transfers never push a site below zero', () => {
  const a = { ...ops.withStock([], 'virar', 'saphale', 'cement', 100)[0], id: 't1', by: 'A', at: 1 }
  const b = { ...ops.withStock([], 'virar', 'palghar', 'cement', 100)[0], id: 't2', by: 'B', at: 2 }
  const settled = settle([a, b])
  expect(settled[0].transfers).toHaveLength(1)
  expect(settled[1].transfers).toHaveLength(0)
  expect(settled[1].lost).toContain('not enough stock left')
  expect(ops.stockAt(settled, 'virar', 'cement')!.have).toBe(40)
})

test('project distinguishes today costs from upcoming committed bills', () => {
  const bill = ops.withBill([], 'Crane repair', -40000, 3, 'boisar')
  const before = ops.project([], 'boisar')
  const after = ops.project(bill, 'boisar')
  expect(after.today).toBe(before.today)
  expect(after.committed).toBe(40000)
  expect(after.spent - before.spent).toBe(40000)
})

test('dependents finds later entries tied to a newly added site', () => {
  const opened = { ...umroli([])[0], id: 'e1', by: 'Office', at: 1 }
  const exp = { ...ops.withExpense([opened], opened.opened!.id, 'Tools', 500).at(-1)!, id: 'e2', by: 'Phone', at: 2 }
  const other = { ...ops.withExpense([opened, exp], 'virar', 'Food', 200).at(-1)!, id: 'e3', by: 'Phone', at: 3 }
  expect(ops.dependents([opened, exp, other], 'e1').map((e) => e.id)).toEqual(['e2'])
})

test('data import validator accepts valid scenario and rejects bad input', () => {
  const validJson = JSON.stringify({
    name: 'Test org',
    today: '2026-12-26',
    sites: [{ id: 's1', name: 'Alpha', kind: 'flats', railMin: 10, budget: 1000000, finish: '2027-06-30' }],
    workers: [{ id: 1, name: 'Asha', trade: 'mason', place: 's1' }],
    cash: { bank: 50000, coming: [{ id: 'p1', what: 'Bill', amount: -5000, inDays: 2, site: 's1' }] },
  })
  const ok = validateScenarioJson(validJson)
  expect(ok.ok).toBe(true)
  expect(validateScenarioJson('{bad').ok).toBe(false)
  expect(validateScenarioJson(JSON.stringify({ sites: [], workers: [], cash: {} })).ok).toBe(false)
  expect(exportAttendanceCsv([])).toContain('ID,Name,Trade')
  expect(exportPayrollCsv([])).toContain('TOTAL')
})

test('place search keeps only usable results', () => {
  const found = [
    { display_name: 'Umroli, Boisar, Palghar, Maharashtra, India', lat: '19.7557614', lon: '72.7604506' },
    { display_name: 'No numbers', lat: 'x', lon: '72' },
    { lat: '19.7', lon: '72.8' },
    null,
  ]
  expect(readPlaces(found)).toEqual([{ name: 'Umroli', where: 'Boisar, Palghar, Maharashtra, India', spot: [19.75576, 72.76045] }])
  expect(readPlaces({ error: 'too many requests' })).toEqual([])
})
