import {
  DATASET_NAME, NOW, STOPS, TODAY, toPayday, TRADES,
  type Dataset, type Payment, type Rates, type Site, type Trade, type Worker,
  ITEM_NAME,
} from '../domain/data'
import { recordsNow } from '../domain/day'
import * as ops from '../domain/ops'
import { SAMPLE } from '../domain/sample'

/** Safely quote one CSV cell (escapes commas, quotes, newlines and guards formula injection). */
function cell(v: string | number | undefined | null): string {
  const s = v === undefined || v === null ? '' : String(v)
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

const toCsv = (headers: string[], rows: (string | number | undefined | null)[][]) =>
  [headers.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')

export function downloadFile(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportAttendanceCsv(state: ops.State) {
  const rows = ops.everyone(state).map((w) => {
    const at = ops.whereIs(state, w)
    const status = ops.statusOf(state, w)
    const ot = ops.otOf(state, w)
    return [
      w.id,
      w.name,
      w.trade,
      w.also ?? '',
      at === 'camp' ? 'Labour camp' : ops.site(state, at).name,
      status,
      ot,
      ops.rateOf(state, w),
      ops.daysWorked(state, w),
      ops.weekPay(state, w),
    ]
  })
  return toCsv(
    ['ID', 'Name', 'Trade', 'Second skill', 'Current site', 'Status today', 'OT hours', 'Day rate (INR)', 'Days this week', 'Week pay (INR)'],
    rows,
  )
}

export function exportPayrollCsv(state: ops.State) {
  const all = ops.everyone(state)
  const rows: (string | number)[][] = all.map((w) => {
    const at = ops.whereIs(state, w)
    const ot = ops.otOf(state, w)
    const days = ops.daysWorked(state, w)
    const base = ops.rateOf(state, w) * days
    // Today's overtime and what is owed from earlier in the week, so each row adds up to what the app shows.
    const overtime = ops.otPay(state, w.trade, ot, ops.rateOf(state, w)) + (w.owed ?? 0)
    return [
      w.id, w.name, w.trade,
      at === 'camp' ? 'Labour camp' : ops.site(state, at).name,
      ops.rateOf(state, w), days, base, ot, overtime, w.advance ?? 0, ops.weekPay(state, w),
    ]
  })
  rows.push(['', 'TOTAL', '', '', '', '', all.reduce((n, w) => n + ops.rateOf(state, w) * ops.daysWorked(state, w), 0), '', all.reduce((n, w) => n + ops.otPay(state, w.trade, ops.otOf(state, w), ops.rateOf(state, w)) + (w.owed ?? 0), 0), all.reduce((n, w) => n + (w.advance ?? 0), 0), ops.weeklyWages(state)])
  return toCsv(
    ['ID', 'Name', 'Trade', 'Site', 'Day rate (INR)', 'Days worked', 'Base pay (INR)', 'OT hours', 'OT pay (INR)', 'Advance (INR)', 'Total due (INR)'],
    rows,
  )
}

export function exportLogCsv(state: readonly ops.Entry[]) {
  const rows = state.map((a) => [
    new Date(a.at).toISOString(),
    a.by,
    a.label,
    ops.actionCost(a),
    a.lost ?? '',
  ])
  return toCsv(['Time', 'By', 'Change', 'Extra cost (INR)', 'Conflict / note'], rows)
}

/** Builds a clean, WhatsApp-ready daily operational summary for sharing. */
export function dailySummaryText(state: ops.State, only?: readonly string[]): string {
  const sites = ops.sites(state).filter((s) => !only || only.includes(s.id))
  const all = ops.everyone(state).filter((w) => !only || only.includes(ops.whereIs(state, w)))
  const inCount = all.filter((w) => ops.isIn(state, w)).length
  const lines: string[] = [
    `*Nirmaan Daily Summary, ${TODAY}*`,
    `Workers in: ${inCount} of ${all.length} (${all.length - inCount} absent)`,
  ]
  if (!sites.length) return [`*Nirmaan Daily Summary, ${TODAY}*`, 'No sites yet.'].join('\n')
  const alerts = only ? only.flatMap((id) => ops.siteDecisions(state, id)) : ops.decisions(state)
  if (alerts.length) {
    lines.push('', '*Open actions:*')
    for (const d of alerts) {
      if (d.kind === 'cash') lines.push(`• Cash short ${ops.rupees(d.short)} on ${d.day}`)
      else if (d.kind === 'gap') lines.push(`• ${ops.site(state, d.site).name}: ${ops.count(d.short, d.trade)} short`)
      else lines.push(`• ${ops.site(state, d.site).name}: ${ops.qty(d.short, d.item)} ${ITEM_NAME[d.item].toLowerCase()} short`)
    }
  } else {
    lines.push('', 'All sites & materials look sorted.')
  }
  const unsent = sites.filter((s) => !ops.hasReported(state, s.id))
  if (unsent.length) lines.push(`Pending attendance: ${unsent.map((s) => s.name).join(', ')}`)
  // Money is left out of a supervisor's summary.
  if (!only) {
    const { lowest } = ops.cashbook(state)
    lines.push(
      '',
      `${toPayday() ? 'Wages earned this week' : 'Wages due today'}: ${ops.rupees(ops.weeklyWages(state))}`,
      `Cash left today: ${ops.rupees(ops.cashToday(state))}`,
      `Lowest cash (${lowest.day}): ${ops.rupees(lowest.balance)}`,
    )
  }
  lines.push('', '*Sites:*')
  for (const s of sites) {
    const p = ops.project(state, s.id)
    const stop = ops.stopped(state, s.id)
    const status = stop ? `STOPPED (${stop.why})` : `${p.done}% built`
    lines.push(`• ${s.name}: ${ops.headcount(state, s.id)} in, ${status}`)
  }
  return lines.join('\n')
}

export function exportScenarioJson(state?: readonly ops.Entry[]): string {
  const pack: Dataset & { changes?: readonly ops.Entry[] } = {
    ...recordsNow(),
    name: DATASET_NAME,
    today: TODAY,
    now: NOW,
    ...(state ? { changes: state } : {}),
  }
  return JSON.stringify(pack, null, 2)
}

export const templateScenarioJson = () => JSON.stringify(SAMPLE, null, 2)

const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isTrade = (v: unknown): v is Trade => typeof v === 'string' && (TRADES as readonly string[]).includes(v)
const isKind = (v: unknown): v is Site['kind'] => ['flats', 'school', 'office', 'shed', 'clinic'].includes(String(v))

/** The listed station a site belongs to: its own, the one it is named after, or the closest by train time. */
function stationFor(s: Partial<Site>) {
  if (STOPS.some(([n]) => n === s.stop)) return s.stop
  if (STOPS.some(([n]) => n === s.name)) return undefined
  return STOPS.reduce((a, b) => (Math.abs(b[1] - Number(s.railMin)) < Math.abs(a[1] - Number(s.railMin)) ? b : a))[0]
}

/** Validates an uploaded JSON scenario before replacing local data. */
export function validateScenarioJson(raw: string): { ok: true; dataset: Dataset; summary: string } | { ok: false; errors: string[] } {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ok: false, errors: ['File is not valid JSON.'] }
  }
  if (!data || typeof data !== 'object') return { ok: false, errors: ['Expected a JSON object at the top level.'] }
  const obj = data as Partial<Dataset>
  const errors: string[] = []

  if (!Array.isArray(obj.sites) || obj.sites.length === 0) errors.push('Missing non-empty "sites" array.')
  if (!Array.isArray(obj.workers) || obj.workers.length === 0) errors.push('Missing non-empty "workers" array.')
  if (!obj.cash || !isNum(obj.cash.bank) || !Array.isArray(obj.cash.coming)) errors.push('Missing "cash" object with numeric "bank" and "coming" array.')
  if (errors.length) return { ok: false, errors }

  const siteIds = new Set<string>()
  const sites: Site[] = []
  for (const [i, s] of (obj.sites as Partial<Site>[]).entries()) {
    const label = `Site #${i + 1}`
    if (!isStr(s.id) || siteIds.has(s.id)) errors.push(`${label}: missing or duplicate "id".`)
    if (!isStr(s.name)) errors.push(`${label}: missing "name".`)
    if (!isNum(s.budget) || s.budget <= 0) errors.push(`${label}: "budget" must be > 0.`)
    if (!isNum(s.railMin)) errors.push(`${label}: missing numeric "railMin".`)
    if (!isStr(s.finish) || !/^\d{4}-\d{2}-\d{2}$/.test(s.finish)) errors.push(`${label}: "finish" must be YYYY-MM-DD.`)
    if (!isKind(s.kind)) errors.push(`${label}: "kind" must be flats, school, office, shed or clinic.`)
    if (s.id) siteIds.add(s.id)
    sites.push({
      ...s,
      id: String(s.id),
      name: String(s.name),
      marathi: typeof s.marathi === 'string' ? s.marathi : '',
      project: typeof s.project === 'string' ? s.project : String(s.name),
      today: typeof s.today === 'string' ? s.today : 'Scheduled work',
      railMin: Number(s.railMin ?? 0),
      stop: stationFor(s),
      need: { mason: 0, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0, ...(s.need ?? {}) },
      attendance: s.attendance === null ? null : (s.attendance ?? { by: '', at: '' }),
      kind: isKind(s.kind) ? s.kind : 'flats',
      workDone: isNum(s.workDone) ? Math.min(100, Math.max(0, s.workDone)) : 0,
      planned: isNum(s.planned) ? Math.min(100, Math.max(0, s.planned)) : 0,
      finish: String(s.finish),
      stages: Array.isArray(s.stages) ? s.stages : [],
      budget: Number(s.budget ?? 1),
      spent: isNum(s.spent) ? s.spent : 0,
      received: isNum(s.received) ? s.received : 0,
      stock: s.stock && typeof s.stock === 'object' ? s.stock : {},
    } as Site)
  }

  const workerIds = new Set<number>()
  const workers: Worker[] = []
  for (const [i, w] of (obj.workers as Partial<Worker>[]).entries()) {
    const label = `Worker #${i + 1}`
    if (!isNum(w.id) || workerIds.has(w.id)) errors.push(`${label}: missing or duplicate numeric "id".`)
    if (!isStr(w.name)) errors.push(`${label}: missing "name".`)
    if (!isTrade(w.trade)) errors.push(`${label}: invalid "trade".`)
    if (w.also !== undefined && !isTrade(w.also)) errors.push(`${label}: invalid "also" trade.`)
    if (w.place !== 'camp' && !siteIds.has(String(w.place))) errors.push(`${label}: unknown "place" (${String(w.place)}).`)
    if (isNum(w.id)) workerIds.add(w.id)
    workers.push({
      ...w,
      id: Number(w.id),
      name: String(w.name),
      trade: isTrade(w.trade) ? w.trade : 'helper',
      place: String(w.place ?? 'camp'),
      present: typeof w.present === 'boolean' ? w.present : true,
      daysThisWeek: isNum(w.daysThisWeek) ? w.daysThisWeek : 6,
    } as Worker)
  }

  const coming: Payment[] = []
  const paymentIds = new Set<string>()
  for (const [i, p] of (obj.cash!.coming as Partial<Payment>[]).entries()) {
    if (!isStr(p.id) || !isStr(p.what) || !isNum(p.amount) || !isNum(p.inDays)) {
      errors.push(`Payment #${i + 1}: requires id, what, numeric amount and numeric inDays.`)
      continue
    }
    if (paymentIds.has(p.id)) {
      errors.push(`Payment #${i + 1}: duplicate "id" (${p.id}).`)
      continue
    }
    paymentIds.add(p.id)
    coming.push({ id: p.id, what: p.what, amount: p.amount, inDays: p.inDays, ...(p.site && siteIds.has(p.site) ? { site: p.site } : {}) })
  }

  const rates: Partial<Rates> = {}
  for (const [t, v] of Object.entries(obj.rates ?? {})) {
    if (isTrade(t) && isNum(v) && v >= 1 && v <= 1e5) rates[t] = v
    else errors.push(`Day rate for "${t}": must be a listed trade and a number of rupees from 1 to 1,00,000.`)
  }

  if (obj.today !== undefined && (!isStr(obj.today) || !/^\d{4}-\d{2}-\d{2}$/.test(obj.today))) {
    errors.push('"today" must be YYYY-MM-DD when provided.')
  }

  if (errors.length) return { ok: false, errors: errors.slice(0, 10) }

  const dataset: Dataset = {
    name: isStr(obj.name) ? obj.name.trim() : 'Imported scenario',
    ...(obj.today ? { today: obj.today } : {}),
    ...(isNum(obj.now) ? { now: obj.now } : {}),
    sites,
    workers,
    cash: { bank: obj.cash!.bank, coming },
    rates,
    ...(Array.isArray(obj.materials) ? { materials: obj.materials.filter((m) => /^m\d+$/.test(String(m?.id)) && isStr(m.name) && isStr(m.unit)) } : {}),
    ...(Array.isArray(obj.ledger) ? { ledger: obj.ledger.filter((l) => isStr(l?.date) && isStr(l.what) && isNum(l.amount)) } : {}),
    ...(Array.isArray(obj.contacts) ? { contacts: obj.contacts.filter((c) => /^c\d+$/.test(String(c?.id)) && isStr(c.name) && isStr(c.phone)) } : {}),
    ...(Array.isArray(obj.notes) ? { notes: obj.notes.filter((n) => isStr(n?.date) && isStr(n?.title)) } : {}),
  }
  return {
    ok: true,
    dataset,
    summary: `${sites.length} ${sites.length === 1 ? 'site' : 'sites'}, ${workers.length} ${workers.length === 1 ? 'worker' : 'workers'}, ${coming.length} upcoming ${coming.length === 1 ? 'payment' : 'payments'}`,
  }
}
