import { expect, test } from 'vitest'
import { ITEMS, PLACES, SITES, WORKERS } from './data'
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
