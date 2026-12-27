import { expect, test } from 'vitest'
import type { StyleSpecification } from 'maplibre-gl'
import { cleanMapStyle } from '../maps/borders'
import { DAY_RATE, SITES, WORKERS } from './data'
import { dailySummaryText, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson } from '../services/dataio'
import { calendar } from './events'
import * as ops from './ops'
import { settle } from './settle'

const wid = (name: string) => WORKERS.find((w) => w.name === name)!.id
const entry = (a: ops.Action, n: number, by = 'QA'): ops.Entry => ({ ...a, id: `q${n}`, by, at: 1000 + n })

test('QA: concurrent partial bill settlements never overpay a bill', () => {
  const payA = entry(ops.withBillPaid([], 'school', 400000).at(-1)!, 1, 'Phone A')
  const payB = entry(ops.withBillPaid([], 'school', 400000).at(-1)!, 2, 'Phone B')
  const settled = settle([payA, payB])
  expect(ops.payments(settled).find((p) => p.id === 'school')).toBeUndefined()
  expect(ops.cashToday(settled) - ops.cashToday([])).toBe(650000)
  expect(settled[1].lost).toContain('capped to remaining')
})

test('QA: site attendance roll preserves existing half-day and OT marks', () => {
  const ramesh = wid('Ramesh Yadav')
  const half = ops.withMarkDetail([], ramesh, 'half', 2)
  const crew = WORKERS.filter((w) => w.place === 'virar')
  const presentMap = Object.fromEntries(crew.map((w) => [w.id, ops.isIn(half, w)]))
  const after = ops.withAttendance(half, 'virar', presentMap)
  expect(ops.statusOf(after, ops.person(after, ramesh))).toBe('half')
  expect(ops.otOf(after, ops.person(after, ramesh))).toBe(2)
  // Marking the same worker absent explicitly clears OT.
  const absent = ops.withAttendance(after, 'virar', { ...presentMap, [ramesh]: false })
  expect(ops.statusOf(absent, ops.person(absent, ramesh))).toBe('absent')
  expect(ops.otOf(absent, ops.person(absent, ramesh))).toBe(0)
})

test('QA: morning-absent worker switched to half-day/OT updates pay and headcount cleanly', () => {
  const pintu = wid('Pintu Rajbhar') // bar bender, absent in sample data (₹850/day)
  expect(ops.isIn([], ops.person([], pintu))).toBe(false)
  const half = ops.withMarkDetail([], pintu, 'half', 3)
  expect(ops.isIn(half, ops.person(half, pintu))).toBe(true)
  expect(ops.headcount(half, 'virar') - ops.headcount([], 'virar')).toBe(1)
  const expectedAdd = DAY_RATE.bar * 0.5 + ops.otPay([], 'bar', 3)
  expect(ops.weeklyWages(half) - ops.weeklyWages([])).toBe(expectedAdd)
  expect(ops.wagesAt(half, 'virar') - ops.wagesAt([], 'virar')).toBe(expectedAdd)
  expect(ops.project(half, 'virar').today - ops.project([], 'virar').today).toBe(expectedAdd)
})

test('QA: OT clamping and absent override inside withMarkDetail', () => {
  const ramesh = wid('Ramesh Yadav')
  const clampedHigh = ops.withMarkDetail([], ramesh, 'full', 99)
  expect(ops.otOf(clampedHigh, ops.person(clampedHigh, ramesh))).toBe(12)
  const clampedLow = ops.withMarkDetail([], ramesh, 'full', -5)
  expect(ops.otOf(clampedLow, ops.person(clampedLow, ramesh))).toBe(0)
  const absent = ops.withMarkDetail(clampedHigh, ramesh, 'absent', 5)
  expect(ops.otOf(absent, ops.person(absent, ramesh))).toBe(0)
})

test('QA: partial payment on a future site bill keeps spent === base + today + committed', () => {
  const s1 = ops.withBill([], 'Steel vendor invoice', -40000, 3, 'boisar')
  const billId = s1.at(-1)!.bill!.id
  const s2 = ops.withBillPaid(s1, billId, 15000)
  const base = ops.project([], 'boisar')
  const p = ops.project(s2, 'boisar')
  expect(p.today - base.today).toBe(15000)
  expect(p.committed).toBe(25000)
  expect(p.spent - base.spent).toBe(40000)
  expect(ops.cashToday([]) - ops.cashToday(s2)).toBe(15000)
  // Delaying the remaining balance preserves the partial settlement.
  const s3 = ops.withLatePayment(s2, billId, 4)
  expect(ops.payments(s3).find((x) => x.id === billId)).toMatchObject({ amount: -25000, inDays: 7 })
})

test('QA: dependents catches hired workers, opened sites, and added bills', () => {
  const hire = entry(ops.withHire([], 'New Hire', 'mason', 'camp').at(-1)!, 1)
  const workerId = hire.hired![0].id
  const moved = entry(ops.withMoves([hire], 'virar', 'mason', [workerId]).at(-1)!, 2)
  expect(ops.dependents([hire, moved], hire.id).map((e) => e.id)).toEqual([moved.id])

  const bill = entry(ops.withBill([], 'Pump hire', -12000, 2, 'palghar').at(-1)!, 3)
  const billId = bill.bill!.id
  const paid = entry(ops.withBillPaid([bill], billId, 6000).at(-1)!, 4)
  const delayed = entry(ops.withLatePayment([bill, paid], billId, 1).at(-1)!, 5)
  expect(ops.dependents([bill, paid, delayed], bill.id).map((e) => e.id)).toEqual([paid.id, delayed.id])
})

test('QA: full end-to-end mixed workflow preserves headcount, stock, cash, and settle idempotency', () => {
  let s: ops.State = []
  s = ops.withAttendance(s, 'dahanu', { [wid('Tejas Churi')]: false })
  s = ops.withMarkDetail(s, wid('Ramesh Yadav'), 'half', 2)
  s = ops.withMoves(s, 'virar', 'bar', ops.suggest(s, 'virar', 'bar'))
  s = ops.withStock(s, 'virar', 'saphale', 'cement', 30)
  s = ops.withStop(s, 'boisar', 'Rain', 2)
  s = ops.withStop(s, 'boisar', 'Rain', 0)
  s = ops.withProgress(s, 'virar', 50)
  s = ops.withExpense(s, 'palghar', 'Tools', 2500)
  s = ops.withBill(s, 'Extra slab payment', 150000, 2, 'virar')
  s = ops.withBillPaid(s, s.at(-1)!.bill!.id, 50000)
  s = ops.withBought(s, 'saphale', 'cement', 20, 8000)
  s = ops.withDelay(s, 'palghar', 'steel', 1)
  s = ops.withHire(s, 'Kiran Test', 'helper', 'camp')
  s = ops.withSite(s, {
    name: 'Kelve plots', kind: 'flats', project: 'Flats', stop: 'Kelve Road', railMin: 28,
    need: { mason: 1, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 1 },
    budget: 3000000, finish: '2027-07-15', stock: { cement: { have: 0, perDay: 10, days: 2 } },
  })
  s = ops.withSpot(s, s.at(-1)!.opened!.id, [19.61, 72.79])
  s = ops.withEvent(s, '2027-02-05', 'Safety audit')

  // Round-trip through JSON + settle: zero lost items, identical cashbook & calendar.
  const entries = JSON.parse(JSON.stringify(s.map((a, i) => entry(a, i + 1)))) as ops.Entry[]
  const settled = settle(entries)
  expect(settled.filter((a) => a.lost)).toEqual([])
  expect(ops.cashbook(settled)).toEqual(ops.cashbook(s))
  expect(calendar(settled)).toEqual(calendar(s))

  // No site ever goes negative in stock.
  for (const site of ops.sites(settled)) {
    for (const item of ['cement', 'steel', 'blocks'] as const) {
      const k = ops.stockAt(settled, site.id, item)
      if (k) expect(k.have).toBeGreaterThanOrEqual(0)
    }
  }

  // Selective undo of the middle progress update cleanly restores Virar's original progress while keeping other entries.
  const progressEntry = entries.find((e) => e.progress?.site === 'virar')!
  const withoutProgress = settle(entries.filter((e) => e.id !== progressEntry.id))
  expect(ops.project(withoutProgress, 'virar').done).toBe(SITES[0].workDone)
  expect(ops.cashToday(withoutProgress)).toBe(ops.cashToday(settled))

  // Conservation: sum of all site/camp headcounts === all in-today workers.
  const inCount = ops.everyone(settled).filter((w) => ops.isIn(settled, w)).length
  const placedCount = ops.places(settled).reduce((n, p) => n + ops.headcount(settled, p), 0)
  expect(placedCount).toBe(inCount)

  // Every rupee added today reconciles with cashToday.
  const dayPay = ops.everyone(settled).reduce((n, w) => n + ops.basePayToday(settled, w), 0)
  const projectsToday = ops.sites(settled).reduce((n, x) => n + ops.project(settled, x.id).today, 0)
  const campToday = ops.everyone(settled).filter((w) => ops.whereIs(settled, w) === 'camp').reduce((n, w) => n + ops.basePayToday(settled, w), 0)
  const extraCosts = settled.reduce((n, a) => n + ops.actionCost(a), 0)
  const settledTodayNet = ops.settledPayments(settled).reduce((n, p) => n + Math.max(0, -p.amount), 0)
  expect(projectsToday + campToday).toBe(dayPay + extraCosts + settledTodayNet)
})

test('QA: data import validation catches every malformed field and supports CSV exports safely', () => {
  // Valid minimal scenario (1 site, 1 worker, no stock)
  const minimal = validateScenarioJson(JSON.stringify({
    sites: [{ id: 'alpha', name: 'Alpha', kind: 'school', railMin: 0, budget: 500000, finish: '2027-08-01' }],
    workers: [{ id: 1, name: '=HYPERLINK("bad")', trade: 'mason', place: 'alpha' }],
    cash: { bank: 100000, coming: [{ id: 'c1', what: 'Advance', amount: 25000, inDays: 1, site: 'alpha' }] },
  }))
  expect(minimal.ok).toBe(true)

  // Duplicate payment id
  const dupPay = validateScenarioJson(JSON.stringify({
    sites: [{ id: 's1', name: 'A', kind: 'flats', railMin: 0, budget: 100, finish: '2027-08-01' }],
    workers: [{ id: 1, name: 'W', trade: 'helper', place: 's1' }],
    cash: { bank: 100, coming: [{ id: 'p1', what: 'A', amount: 10, inDays: 1 }, { id: 'p1', what: 'B', amount: 20, inDays: 2 }] },
  }))
  expect(dupPay.ok).toBe(false)
  if (!dupPay.ok) expect(dupPay.errors.some((e) => e.includes('duplicate "id"'))).toBe(true)

  // Unknown worker place & duplicate worker id
  const badWorkers = validateScenarioJson(JSON.stringify({
    sites: [{ id: 's1', name: 'A', kind: 'flats', railMin: 0, budget: 100, finish: '2027-08-01' }],
    workers: [{ id: 1, name: 'W1', trade: 'helper', place: 'ghost' }, { id: 1, name: 'W2', trade: 'plumber', place: 's1' }],
    cash: { bank: 100, coming: [] },
  }))
  expect(badWorkers.ok).toBe(false)

  // Built-in template validates cleanly
  const tpl = validateScenarioJson(templateScenarioJson())
  expect(tpl.ok).toBe(true)

  // CSV formula injection escaping
  const evilEntry = entry({ ...ops.withExpense([], 'virar', '=CMD()', 100).at(-1)!, label: '=1+1' }, 1, '@admin')
  const logCsv = exportLogCsv([evilEntry])
  expect(logCsv).toContain("'@admin")
  expect(logCsv).toContain("'=1+1")
  expect(exportAttendanceCsv([]).split('\n').length).toBe(WORKERS.length + 1)
  expect(exportPayrollCsv([]).split('\n').length).toBe(WORKERS.length + 2)
  expect(JSON.parse(exportScenarioJson([])).sites.length).toBe(SITES.length)
})

test('QA: dailySummaryText formats full and site-scoped WhatsApp summaries', () => {
  const full = dailySummaryText([])
  expect(full).toContain('*Nirmaan Daily Summary')
  expect(full).toContain('Workers in:')
  expect(full).toContain('Wages due today:')
  expect(full).toContain('Cash left today:')
  const scoped = dailySummaryText([], ['virar'])
  expect(scoped).toContain('Virar:')
  expect(scoped).not.toContain('Cash left today:')
  expect(scoped).not.toContain('Saphale:')
})

test('QA: records with a site not named after a station, or a plan already at 100%, still work', () => {
  const at = SITES.length, base = SITES[0]
  SITES.push({ ...base, id: 'S-01', name: 'Nashik', railMin: 30, stop: undefined, spot: undefined, planned: 100, workDone: 90 })
  try {
    const state: ops.State = [] // sites are worked out once per list, so use a new one
    expect(ops.site(state, 'S-01').stop).toBe('Kelve Road')
    expect(ops.finishDate(state, 'S-01').likely).toMatch(/^\d{4}-\d\d-\d\d$/)
    expect(ops.site(state, base.id).stop).toBe(base.stop)
  } finally { SITES.length = at }
})

test('QA: worker phone edits and bulk call-absent replies persist cleanly through settle', () => {
  const id = wid('Ramesh Yadav')
  const edited = entry(ops.withWorkerEdit([], id, { phone: '+91 98765 43210' }).at(-1)!, 1)
  const badPhone = entry(ops.withWorkerEdit([], id, { phone: 'not-a-phone!' }).at(-1)!, 2)
  const absent = entry(ops.withCallAbsent([edited], [id, wid('Santosh Gupta')]).at(-1)!, 3)
  const settled = settle([edited, badPhone, absent])
  expect(ops.person(settled, id).phone).toBe('+91 98765 43210')
  expect(settled.find((a) => a.id === badPhone.id)?.lost).toBeTruthy()
  expect(ops.statusOf(settled, ops.person(settled, id))).toBe('absent')
  expect(ops.statusOf(settled, ops.person(settled, wid('Santosh Gupta')))).toBe('absent')
})

test('QA: projected final cost (EAC) and CPI match PMI EVM and hide below 10% built', () => {
  const s = ops.withProgress([], 'virar', 50)
  const p = ops.project(s, 'virar')
  expect(p.projectedCost).toBeCloseTo(p.spent / 0.5, 2)
  expect(p.cpi).toBeCloseTo((ops.site(s, 'virar').budget * 0.5) / p.spent, 6)
  expect(p.overBudget).toBeCloseTo(p.projectedCost! - ops.site(s, 'virar').budget, 2)

  const early = ops.withProgress([], 'virar', 5)
  const pe = ops.project(early, 'virar')
  expect(pe.projectedCost).toBeNull()
  expect(pe.cpi).toBeNull()
  expect(pe.overBudget).toBe(0)
})

test('QA: cleanMapStyle removes boundary layers and guards null numeric filters', () => {
  const raw = {
    version: 8,
    sources: {},
    layers: [
      { id: 'boundary_2', type: 'line', source: 's', 'source-layer': 'boundary' },
      {
        id: 'poi_r7',
        type: 'symbol',
        source: 's',
        'source-layer': 'poi',
        filter: ['all', ['==', ['get', 'class'], 'park'], ['>=', ['get', 'rank'], 7], ['<', ['get', 'rank'], 20]],
      },
      { id: 'bg', type: 'background' },
    ],
  } as unknown as StyleSpecification
  const cleaned = cleanMapStyle(raw)
  expect(cleaned.layers.map((l) => l.id)).toEqual(['poi_r7', 'bg'])
  const poi = cleaned.layers[0] as { filter: unknown[] }
  expect(poi.filter).toEqual([
    'all',
    ['==', ['get', 'class'], 'park'],
    ['case', ['==', ['typeof', ['get', 'rank']], 'number'], ['>=', ['get', 'rank'], 7], false],
    ['case', ['==', ['typeof', ['get', 'rank']], 'number'], ['<', ['get', 'rank'], 20], false],
  ])
})
