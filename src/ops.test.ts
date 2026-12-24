import { expect, test } from 'vitest'
import { HOLIDAYS, ITEMS, PLACES, SITES, TODAY, WORKERS } from './data'
import { calendar, withTrucksGrouped } from './events'
import { addDays, addMonths, daysBetween, monthGrid, weekday } from './dates'
import * as ops from './ops'

const total = (s: ops.State) => PLACES.reduce((n, p) => n + ops.headcount(s, p), 0)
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
  expect(ops.canMove(raju.after, ops.person([], id('Raju Besra')))).toBe(false)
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

test('a late client payment is harmless until a bill falls before it', () => {
  expect(ops.decisions(ops.withLatePayment([], 'school', 5)).some((d) => d.kind === 'cash')).toBe(false)
  const broke = ops.withExpense([], 'virar', 'Repair', 40000)
  expect(ops.decisions(broke)[0]).toMatchObject({ kind: 'cash', day: 'Tue 29' })
  const fix = ops.billToDelay(broke)!
  expect(fix.bill.id).toBe('hire')
  expect(ops.cashbook(fix.after).lowest.balance).toBeGreaterThanOrEqual(0)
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
