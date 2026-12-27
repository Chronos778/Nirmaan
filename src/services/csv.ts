// Reads a spreadsheet of workers saved as CSV, and says what it will add and what it can't.
import { TRADES, type PlaceId, type Trade, type Worker } from '../domain/data'
import * as ops from '../domain/ops'
import { cleanPhone } from '../app/reach'

/** Quoted cells may hold commas, line breaks and doubled quotes. Excel in some regions writes semicolons. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, ''), first = t.split(/\r?\n/, 1)[0]
  const sep = first.includes(',') ? ',' : first.includes(';') ? ';' : '\t'
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quoted) {
      if (c !== '"') cell += c
      else if (t[i + 1] === '"') { cell += c; i++ }
      else quoted = false
    } else if (c === '"') quoted = true
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  row.push(cell); rows.push(row)
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}

const TRADE_WORDS: Record<Trade, string[]> = {
  mason: ['mason', 'masons', 'mistri', 'mistry', 'raj mistri', 'गवंडी', 'मिस्त्री', 'राजमिस्त्री'],
  bar: ['bar', 'bar bender', 'barbender', 'bar benders', 'steel fixer', 'सळई कारागीर', 'सरिया मिस्त्री'],
  carpenter: ['carpenter', 'carpenters', 'sutar', 'badhai', 'सुतार', 'बढ़ई'],
  electrician: ['electrician', 'electricians', 'wireman', 'इलेक्ट्रीशियन', 'वायरमन'],
  plumber: ['plumber', 'plumbers', 'प्लंबर'],
  helper: ['helper', 'helpers', 'labour', 'labourer', 'mazdoor', 'हेल्पर', 'मजूर', 'मज़दूर'],
}
const HEADINGS = {
  name: ['name', 'worker', 'worker name', 'नाव', 'नाम'],
  trade: ['trade', 'work', 'skill', 'काम'],
  site: ['site', 'place', 'साईट', 'साइट'],
  phone: ['phone', 'mobile', 'phone number', 'contact', 'फोन', 'फ़ोन'],
  rate: ['day rate', 'day_rate', 'rate', 'daily wage', 'wage', 'दर'],
}
export const TEMPLATE = 'name,trade,site,phone,day rate\nRamesh Yadav,mason,Virar,9820000001,950\nSunita Devi,helper,Camp,,\n'
export const MOST_ROWS = 500

export type NewWorker = Pick<Worker, 'name' | 'trade' | 'place' | 'phone' | 'rate'>
export interface ImportPlan {
  add: NewWorker[]; skipped: { line: number; why: string }[]; error?: string
  /** Sites named in the file that the company doesn't have, waiting for the person to say what to do. */
  missing: { site: string; rows: number }[]
}

export function planImport(state: ops.State, text: string, chosen: Record<string, PlaceId> = {}): ImportPlan {
  const rows = parseCsv(text)
  const head = (rows[0] ?? []).map((h) => h.toLowerCase())
  const at = (k: keyof typeof HEADINGS) => head.findIndex((h) => HEADINGS[k].includes(h))
  const col = { name: at('name'), trade: at('trade'), site: at('site'), phone: at('phone'), rate: at('rate') }
  const fail = (error: string): ImportPlan => ({ add: [], skipped: [], missing: [], error })
  if (col.name < 0 || col.trade < 0) return fail('The first line must name the columns, with at least "name" and "trade".')
  if (rows.length < 2) return fail('There are no workers under the column names.')
  if (rows.length - 1 > MOST_ROWS) return fail(`Load at most ${MOST_ROWS} workers at a time.`)

  const places = new Map<string, PlaceId>([['camp', 'camp'], ['labour camp', 'camp'], ['', 'camp']])
  for (const s of ops.working(state)) { places.set(s.name.toLowerCase(), s.id); if (s.marathi) places.set(s.marathi, s.id) }
  for (const [name, place] of Object.entries(chosen)) if (!places.has(name)) places.set(name, place)
  const key = (name: string, phone: string | undefined, place: PlaceId) => `${name.toLowerCase()}|${phone || place}`
  const have = new Set(ops.everyone(state).map((w) => key(w.name, w.phone, ops.whereIs(state, w))))
  const out: ImportPlan = { add: [], skipped: [], missing: [] }
  rows.slice(1).forEach((r, i) => {
    const skip = (why: string) => out.skipped.push({ line: i + 2, why })
    const name = (r[col.name] ?? '').replace(/\s+/g, ' '), said = (r[col.trade] ?? '').toLowerCase()
    const trade = TRADES.find((t) => TRADE_WORDS[t].includes(said))
    const where = r[col.site] ?? '', place = places.get(where.toLowerCase())
    const raw = r[col.phone] ?? '', phone = raw ? cleanPhone(raw) : ''
    const money = (r[col.rate] ?? '').replace(/[₹,\s]/g, ''), rate = money ? Number(money) : undefined
    if (name.length < 2 || name.length > 60) return skip('No name')
    if (!trade) return skip(said ? `"${r[col.trade]}" is not a trade here` : 'No trade')
    if (raw && !phone) return skip(`"${raw}" is not a 10 digit phone number. Excel may have shortened it: format the column as text.`)
    if (rate !== undefined && !(rate >= 100 && rate <= 10000)) return skip(`Day rate "${r[col.rate]}" should be between 100 and 10000`)
    if (!place) {
      const found = out.missing.find((x) => x.site.toLowerCase() === where.toLowerCase())
      if (found) found.rows++
      else out.missing.push({ site: where, rows: 1 })
      return
    }
    const k = key(name, phone || undefined, place)
    if (have.has(k)) return skip(`${name} is already there`)
    have.add(k)
    out.add.push({ name, trade, place, ...(phone ? { phone } : {}), ...(rate ? { rate } : {}) })
  })
  return out
}
