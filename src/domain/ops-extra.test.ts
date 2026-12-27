import { expect, test } from 'vitest'
import { HOLIDAYS, SITES, TODAY, WORKERS } from './data'
import { exportAttendanceCsv, exportPayrollCsv, validateScenarioJson } from '../services/dataio'
import { calendar, withTrucksGrouped } from './events'
import { addDays, addMonths, daysBetween, monthGrid, weekday } from './dates'
import { pins } from '../maps/LineMap'
import * as ops from './ops'
import { readSubject } from '../services/photos'
import { settle } from './settle'
import { fromStation, nearestStation, readPlaces, readSpot } from '../maps/spot'

const total = (s: ops.State) => ops.places(s).reduce((n, p) => n + ops.headcount(s, p), 0)
const id = (n: string) => WORKERS.find((w) => w.name === n)!.id
const show = (d: ops.Decision) => (d.kind === 'cash' ? `cash ${d.short}` : `${d.kind} ${d.site} ${d.short}`)


const umroli = (s: ops.State) => ops.withSite(s, {
  name: 'Umroli flats', kind: 'flats', project: 'Flats', stop: 'Umroli', railMin: 42, budget: 5000000, finish: '2027-06-30',
  need: { mason: 2, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 1 }, stock: { cement: { have: 0, perDay: 10, days: 2 } },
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
  const at = (coordinates: unknown, properties: object) => ({ geometry: { coordinates }, properties })
  const umroli = at([72.7604506, 19.7557614], { name: 'Umroli', city: 'Boisar', county: 'Palghar', state: 'Maharashtra', countrycode: 'IN' })
  const found = { features: [
    umroli,
    umroli,
    at(['x', 'y'], { name: 'No numbers', countrycode: 'IN' }),
    at([72.8, 19.7], { countrycode: 'IN' }),
    at([67, 24.9], { name: 'Across the border', countrycode: 'PK' }),
    null,
  ] }
  expect(readPlaces(found)).toEqual([{ name: 'Umroli', where: 'Boisar, Palghar, Maharashtra', spot: [19.75576, 72.76045] }])
  expect(readPlaces({ message: 'too many requests' })).toEqual([])
  expect(readPlaces(null)).toEqual([])
})

test('a photo of an earlier month belongs to its site, and other names are left alone', () => {
  expect(readSubject('site:virar@2026-08')).toEqual({ of: 'site:virar', month: '2026-08' })
  expect(readSubject('site:virar')).toEqual({ of: 'site:virar' })
  expect(readSubject('worker:7:A@2026-08')).toEqual({ of: 'worker:7:A@2026-08' })
})
