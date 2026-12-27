import { afterEach, expect, test } from 'vitest'
import { CASH, load, TODAY, WORKERS } from './data'
import { bookDay, closeDay, nextWorkday, rollTo } from './day'
import { calendar } from './events'
import * as ops from './ops'
import { SAMPLE, sampleFor } from './sample'
import { settle } from './settle'

afterEach(() => load(SAMPLE))
const entries = (state: ops.State) => state.map((a, i) => ({ ...a, id: `c${i}`, by: 'T', at: i }) as ops.Entry)
const who = (name: string) => WORKERS.find((w) => w.name === name)!.id
const roll = (state: ops.State, to: string) => JSON.parse(JSON.stringify(rollTo(SAMPLE, SAMPLE.today!, entries(state), to))) as typeof SAMPLE

test('Sunday belongs to Saturday, and Saturday is followed by Monday', () => {
  expect([bookDay('2026-12-26'), bookDay('2026-12-27'), bookDay('2026-12-28')]).toEqual(['2026-12-26', '2026-12-26', '2026-12-28'])
  expect([nextWorkday('2026-12-26'), nextWorkday('2026-12-28')]).toEqual(['2026-12-28', '2026-12-29'])
})

test('closing Saturday pays the wages, and Monday opens with what was left', () => {
  let s: ops.State = ops.withExpense([], 'virar', 'Tools', 2500)
  s = ops.withMoves(s, 'virar', 'bar', [who('Raju Besra')])
  s = ops.withBillPaid(s, 'supplier', 100000)
  const evening = ops.cashToday(s), spent = ops.project(s, 'virar').spent, used = ops.stockAt(s, 'virar', 'cement')!
  load(roll(s, '2026-12-28'))
  expect(TODAY).toBe('2026-12-28')
  expect(CASH.bank).toBe(evening)
  // A new day of wages has started, on top of everything spent by Saturday night.
  expect(ops.project([], 'virar').spent - ops.project([], 'virar').today).toBe(spent)
  expect(ops.stockAt([], 'virar', 'cement')).toMatchObject({ have: used.have - used.today, days: used.days - 1 })
  expect(ops.whereIs([], ops.person([], who('Raju Besra')))).toBe('virar')
  expect(WORKERS.every((w) => w.daysThisWeek === 1 && w.present)).toBe(true)
  // What is left of the bill is still due on the same date: Saturday plus two days.
  expect(ops.payments([]).find((p) => p.id === 'supplier')).toMatchObject({ amount: -110000, inDays: 0 })
  expect(ops.hasReported([], 'virar')).toBe(false)
})

test('overtime and half days earned in the week are paid on Saturday, once', () => {
  const ramesh = who('Ramesh Yadav')
  const monday = roll([], '2026-12-28')
  load(monday)
  const marked = entries(ops.withMarkDetail([], ramesh, 'half', 2))
  const saturday = rollTo(monday, '2026-12-28', marked, '2027-01-02')
  load(saturday)
  const w = ops.person([], ramesh), pay = 900 * 0.5 + ops.otPay([], 'mason', 2)
  // Tuesday to Friday nobody opened the app, so only Monday and today count.
  expect(ops.weekPay([], w)).toBe(pay + 900)
  load(rollTo(saturday, '2027-01-02', [], '2027-01-04'))
  expect(ops.weekPay([], ops.person([], ramesh))).toBe(900)
})

test('days when nobody opened the app cost nothing and use nothing', () => {
  const monday = roll([], '2026-12-28')
  load(monday)
  const first = { spent: monday.sites[0].spent, have: monday.sites[0].stock.cement!.have, bank: CASH.bank }
  const later = rollTo(monday, '2026-12-28', [], '2026-12-31')
  load(monday)
  const day = closeDay([])
  expect(later.sites[0].spent).toBe(day.sites[0].spent)
  expect(later.sites[0].stock.cement!.have).toBe(day.sites[0].stock.cement!.have)
  expect(first.spent).toBeLessThan(day.sites[0].spent)
  expect(later.cash.bank).toBe(first.bank)
})

test('the plan reaches 100% at handover, a stop runs out, and a finished month joins the history', () => {
  const s = ops.withEvent(ops.withWork(ops.withStop([], 'boisar', 'Rain', 2), 'virar', 'Curing'), '2027-01-20', 'Client visit', 'virar')
  const monday = roll(s, '2026-12-28')
  load(monday)
  expect(ops.stopped([], 'boisar')).toEqual({ why: 'Rain', days: 1 })
  expect(ops.site([], 'virar').today).toBe('Curing')
  expect(calendar([]).some((e) => e.title === 'Client visit')).toBe(true)
  const january = rollTo(monday, '2026-12-28', [], '2027-01-04')
  const virar = january.sites.find((x) => x.id === 'virar')!
  expect(virar.history!.at(-1)).toMatchObject({ month: '2026-12', built: 46 })
  expect(january.sites.find((x) => x.id === 'boisar')!.paused).toBeUndefined()
  const end = rollTo(monday, '2026-12-28', [], '2027-07-01')
  expect(end.sites.find((x) => x.id === 'virar')!.planned).toBe(100)
  load(end)
  // Past the handover date every screen still has something sensible to say.
  for (const x of ops.sites([])) {
    expect(ops.finishDate([], x.id).likely! >= TODAY).toBe(true)
    expect(ops.timeline([], x.id).every((p) => Number.isFinite(p.built + p.planned + p.spent))).toBe(true)
  }
  expect(calendar([]).length).toBeLessThan(2000)
})

test('someone who leaves is paid on Saturday and then comes off the list', () => {
  const id = who('Sonu Kumar'), monday = roll([], '2026-12-28')
  load(monday)
  const saturday = rollTo(monday, '2026-12-28', entries(ops.withLeft([], id)), '2027-01-02')
  load(saturday)
  expect(ops.isIn([], ops.person([], id))).toBe(false)
  expect(ops.weekPay([], ops.person([], id))).toBe(600)
  load(rollTo(saturday, '2027-01-02', [], '2027-01-04'))
  expect(ops.person([], id)).toBeUndefined()
})

test('every day of the week works, for the sample and for a company with nothing in it', () => {
  for (const day of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']) {
    load(sampleFor(day))
    const { rows } = ops.cashbook([]), wages = rows.filter((r) => r.id.startsWith('wages'))
    expect(ops.dateLabel(wages[0].inDays)).toMatch(day === '2027-01-09' ? /Today/ : /^Sat 9/)
    // The whole week costs the same whichever day you look, give or take who was away.
    expect(-wages[0].amount).toBeGreaterThan(4e5)
    expect(ops.workday(1)).toBe(['Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Monday'][['04', '05', '06', '07', '08', '09'].indexOf(day.slice(8))])
    expect(calendar([]).length).toBeGreaterThan(20)

    load({ today: day, sites: [], workers: [], cash: { bank: 5000, coming: [] } })
    expect([ops.cashToday([]), ops.decisions([]).length, ops.sites([]).length]).toEqual([5000, 0, 0])
    expect(calendar([]).length).toBeGreaterThan(0)
  }
})

test('the first site, worker and bill of an empty company survive the night', () => {
  load({ today: '2026-12-28', sites: [], workers: [], cash: { bank: 200000, coming: [] } })
  let s = ops.withSite([], { name: 'Umroli flats', kind: 'flats', project: 'Flats', stop: 'Umroli', railMin: 42, need: { mason: 1, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 }, budget: 3e6, finish: '2027-08-01', stock: { cement: { have: 0, perDay: 10, days: 1 } } })
  const id = s.at(-1)!.opened!.id
  s = ops.withHire(s, 'Asha Patil', 'mason', id)
  s = ops.withBought(s, id, 'cement', 50, 0)
  s = ops.withBill(s, 'Advance', 100000, 3, id)
  s = ops.withBank(s, 250000)
  const next = rollTo({ sites: [], workers: [], cash: { bank: 200000, coming: [] } }, '2026-12-28', entries(settle(entries(s))), '2026-12-29')
  load(next)
  expect(ops.site([], id)).toMatchObject({ started: '2026-12-28', spent: 900 })
  expect(ops.stockAt([], id, 'cement')).toMatchObject({ have: 40, days: 0, truck: 'today' })
  expect(CASH).toMatchObject({ bank: 250000, coming: [{ what: 'Advance', inDays: 2 }] })
  expect(ops.crewAt([], id, 'mason')).toHaveLength(1)
  // The truck was due and came, so the next one is a week out.
  load(rollTo(next, '2026-12-29', entries(ops.withBought([], id, 'cement', 60, 0)), '2026-12-30'))
  expect(ops.stockAt([], id, 'cement')).toMatchObject({ have: 90, days: 6 })
})

test('a contractor sets their own day rates, and they last', () => {
  const ramesh = who('Ramesh Yadav'), w = ops.person([], ramesh), usual = ops.weekPay([], w)
  const s = ops.withRates([], { ...ops.ratesOf([]), mason: 1000 })
  expect(s[0].label).toBe('Mason day rate set to ₹1,000')
  expect(ops.weekPay(s, w)).toBe((usual / 900) * 1000)
  expect(ops.otPay(s, 'mason', 8)).toBe(1500)
  expect(ops.cashToday(s)).toBe(ops.cashToday([]) - (ops.weeklyWages(s) - ops.weeklyWages([])))
  expect(ops.consequences([], s).map((c) => c.text)[0]).toMatch(/^This week's wages come to ₹[\d,]+, up from ₹[\d,]+$/)
  // Saving the same rates again records nothing.
  expect(ops.withRates(s, ops.ratesOf(s))).toBe(s)
  const evening = ops.cashToday(s)
  load(roll(s, '2026-12-28'))
  expect(CASH.bank).toBe(evening)
  expect(ops.weekPay([], ops.person([], ramesh))).toBe(1000)
  load(rollTo(roll(s, '2026-12-28'), '2026-12-28', [], '2026-12-30'))
  expect(ops.ratesOf([])).toMatchObject({ mason: 1000, helper: 600 })
  // Rates that make no sense are left out when they arrive.
  expect(settle(entries([{ label: 'x', moves: [], transfers: [], rates: { ...ops.ratesOf([]), bar: 0 } }]))[0].lost).toBeTruthy()
})

test('a supervisor is not told about money', () => {
  const after = ops.withExpense(ops.withProgress([], 'virar', 50), 'virar', 'Tools', 900000)
  expect(ops.consequences([], after).some((c) => c.text.includes('₹') || c.text.includes('budget'))).toBe(true)
  const told = ops.consequences([], after, false)
  expect(told.length).toBeGreaterThan(0)
  expect(told.some((c) => c.text.includes('₹') || c.text.includes('budget'))).toBe(false)
})

test('a material the site never kept can arrive, is counted, and is still there on Monday', () => {
  expect(ops.stockAt([], 'dahanu', 'steel')).toBeNull()
  let s = ops.withBought([], 'dahanu', 'steel', 600, 0, { perDay: 100, days: 5 })
  expect(ops.stockAt(s, 'dahanu', 'steel')).toMatchObject({ have: 600, perDay: 100, days: 5, short: 0 })
  expect(ops.consequences([], s)).toBeDefined()
  s = ops.withBought(s, 'dahanu', 'steel', 60, 0)
  expect(ops.stockAt(s, 'dahanu', 'steel')).toMatchObject({ have: 660, perDay: 100 })
  expect(settle(entries(s)).filter((a) => !a.lost)).toHaveLength(2)
  expect(closeDay(s).sites.find((x) => x.id === 'dahanu')!.stock.steel).toEqual({ have: 560, perDay: 100, days: 4 })
  // Without a plan, what came is taken to last until the next truck.
  expect(ops.stockAt(ops.withBought([], 'dahanu', 'steel', 600, 0), 'dahanu', 'steel')).toMatchObject({ perDay: 100, days: 6, short: 0 })
})

test('the office edits and removes sites and workers, and it lasts into the next day', () => {
  const raju = who('Raju Besra'), virar = ops.site([], 'virar')
  let s: ops.State = ops.withSiteEdit([], 'virar', { name: 'Virar West', budget: 12345678, need: { mason: 9, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 } })
  s = ops.withWorkerEdit(s, raju, { name: 'Raju B', trade: 'mason' })
  expect(ops.site(s, 'virar')).toMatchObject({ name: 'Virar West', budget: 12345678, railMin: virar.railMin })
  expect(ops.cell(s, 'virar', 'mason').need).toBe(9)
  expect(ops.cell(s, 'virar', 'bar').need).toBe(0)
  expect(ops.person(s, raju)).toMatchObject({ name: 'Raju B', trade: 'mason' })
  const gone = WORKERS.find((w) => w.place === 'virar' && w.id !== raju)!
  s = ops.withWorkerRemoved(s, gone.id)
  s = ops.withSiteClosed(s, 'saphale')
  expect(ops.everyone(s).some((w) => w.id === gone.id)).toBe(false)
  expect(ops.sites(s).some((x) => x.id === 'saphale')).toBe(false)
  // Its people wait at the camp, and old mentions of the site still have a name.
  expect(ops.everyone(s).filter((w) => ops.whereIs(s, w) === 'saphale')).toHaveLength(0)
  expect(ops.site(s, 'saphale').name).toBe('Saphale')
  expect(settle(entries(s)).filter((a) => a.lost)).toEqual([])
  expect(() => ops.consequences([], ops.withSiteClosed([], 'saphale'), true)).not.toThrow()
  const monday = roll(s, '2026-12-28')
  expect(monday.sites.some((x) => x.id === 'saphale')).toBe(false)
  expect(monday.sites.find((x) => x.id === 'virar')).toMatchObject({ name: 'Virar West', budget: 12345678 })
  expect(monday.workers.some((w) => w.id === gone.id || w.place === 'saphale')).toBe(false)
  expect(monday.workers.find((w) => w.id === raju)).toMatchObject({ name: 'Raju B', trade: 'mason' })
  expect([...(monday.notes ?? []), ...monday.cash.coming].some((x) => x.site === 'saphale')).toBe(false)
  load(monday)
  expect(ops.sites([]).length).toBe(monday.sites.length)
})

test('own materials, contacts and phone numbers carry into the next day, and can be removed', () => {
  const raju = who('Raju Besra')
  let s: ops.State = ops.withMaterial([], { name: 'Sand', unit: 'loads' })
  const sand = ops.materials(s)[0].id
  s = ops.withBought(s, 'virar', sand, 5, 0, { perDay: 1, days: 3 })
  s = ops.withContact(s, { kind: 'supplier', name: 'Patil Sand', phone: '9800000001', items: [sand, 'cement'] })
  s = ops.withWorkerEdit(s, raju, { phone: '9800000002' })
  s = ops.withHire(s, 'New Person', 'mason', 'virar', '9800000003')
  expect(settle(entries(s)).filter((a) => a.lost)).toEqual([])
  expect(ops.suppliersOf(s, sand).map((c) => c.name)).toEqual(['Patil Sand'])
  expect(ops.stockAt(s, 'virar', sand)).toMatchObject({ have: 5, perDay: 1 })
  expect(ops.qty(1, sand)).toBe('1 load')
  const monday = roll(s, '2026-12-28')
  load(monday)
  expect(ops.items([])).toEqual(['cement', 'steel', 'blocks', sand])
  expect(ops.stockAt([], 'virar', sand)).toMatchObject({ have: 4 })
  expect(ops.contacts([])[0]).toMatchObject({ phone: '9800000001' })
  expect(ops.person([], raju).phone).toBe('9800000002')
  expect(monday.workers.find((w) => w.name === 'New Person')?.phone).toBe('9800000003')
  // Removing the material takes its stock off every site, and removing a contact drops them.
  let t: ops.State = ops.withMaterial([], { id: sand, name: 'Sand', unit: 'loads', removed: true })
  t = ops.withContact(t, { ...ops.contacts([])[0], removed: true })
  expect(ops.contacts(t)).toEqual([])
  const after = JSON.parse(JSON.stringify(rollTo(monday, monday.today!, entries(t), '2026-12-29'))) as typeof SAMPLE
  expect(after.materials).toEqual([])
  expect(after.sites.find((x) => x.id === 'virar')!.stock).not.toHaveProperty(sand)
})

test('a delivery of a material nobody defined is left out', () => {
  const list = entries([{ label: 'x', moves: [], transfers: [], bought: { site: 'virar', item: 'm999', qty: 1, perDay: 1, days: 1 } }])
  expect(settle(list)[0].lost).toBeTruthy()
})

test('a site far away gets road travel times, is not suggested for same-day moves, and keeps its pin', () => {
  let s: ops.State = ops.withSite([], { name: 'Delhi block', kind: 'office', project: 'Office', railMin: 0, stop: 'Virar', spot: [28.61, 77.21], need: { mason: 1, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 }, budget: 100000, finish: '2027-06-01', stock: {} })
  const delhi = ops.sites(s).find((x) => x.name === 'Delhi block')!.id
  expect(ops.travelMin(s, 'virar', delhi)).toBeGreaterThan(1500)
  expect(ops.travelMin(s, 'virar', 'saphale')).toBe(20)
  // The camp is with the other sites, so nobody there is offered to Delhi either.
  expect(ops.travelMin(s, 'camp', delhi)).toBeGreaterThan(1500)
  expect(ops.candidates(s, delhi, 'mason', [])).toEqual([])
  expect(ops.stockSource(s, delhi, 'cement')).toBeFalsy()
  expect(ops.clock(1500)).toBe('1:00 am, 1 day later')
})

test('every payment stays on record after the day is closed, and adds up to the change in the bank', () => {
  let s: ops.State = ops.withExpense([], 'virar', 'Transport', 400)
  s = ops.withMoves(s, 'virar', 'bar', [who('Raju Besra')])
  s = ops.withBillPaid(s, 'supplier', 100000)
  expect(ops.ledger(s).map((l) => l.what)).toContain('Transport')
  const bank = ops.bankOf(s)
  load(roll(s, '2026-12-28'))
  const lines = ops.ledger([])
  expect(lines.find((l) => l.what === 'Transport')).toMatchObject({ amount: -400, site: 'Virar', date: '2026-12-26', by: 'T' })
  expect(lines.map((l) => l.what)).toContain('Weekly wages')
  expect(bank + lines.reduce((n, l) => n + l.amount, 0)).toBe(CASH.bank)
  // A later day adds to the list and keeps what was there.
  load(JSON.parse(JSON.stringify(rollTo({ ...SAMPLE, today: '2026-12-28', ledger: [...lines].reverse() }, '2026-12-28', entries(ops.withExpense([], 'virar', 'Tools', 50)), '2026-12-29'))))
  expect(ops.ledger([])).toHaveLength(lines.length + 1)
})

test('a finished site can be handed over early: its people go free and it asks for nothing, also next day', () => {
  let s: ops.State = ops.withProgress([], 'virar', 100)
  const crew = ops.headcount(s, 'virar'), camp = ops.headcount(s, 'camp')
  s = ops.withHandover(s, 'virar')
  expect(ops.headcount(s, 'virar')).toBe(0)
  expect(ops.headcount(s, 'camp')).toBe(camp + crew)
  expect(ops.siteDecisions(s, 'virar')).toEqual([])
  expect(ops.working(s).map((x) => x.id)).not.toContain('virar')
  expect(ops.finishDate(s, 'virar').late).toBeLessThan(0)
  expect(settle(entries(s)).every((a) => !(a as { lost?: string }).lost)).toBe(true)
  load(roll(s, '2026-12-28'))
  expect(ops.site([], 'virar').handedOver).toBe('2026-12-26')
  expect(ops.headcount([], 'virar')).toBe(0)
  expect(ops.finishDate([], 'virar').likely).toBe('2026-12-26')
  expect(ops.working(ops.withReopened([], 'virar')).map((x) => x.id)).toContain('virar')
})

test('a new material and its supplier are one change, and last past the day', () => {
  const s = ops.withSupplied([], { name: 'Waterproofing', unit: 'litres' }, { name: 'Dr Fix Traders', phone: '9820012345' })
  expect(s).toHaveLength(1)
  load(roll(s, '2026-12-28'))
  const made = ops.materials([]).find((m) => m.name === 'Waterproofing')!
  expect(ops.suppliersOf([], made.id).map((c) => c.name)).toEqual(['Dr Fix Traders'])
})
