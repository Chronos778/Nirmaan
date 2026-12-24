import { CASH, HOLIDAYS, ITEMS, SITES, TODAY, type Item, type SiteId } from './data'
import { addDays, addMonths, daysBetween, shortDate, weekday } from './dates'
import * as ops from './ops'

export type EventKind = 'finish' | 'late' | 'stage' | 'wages' | 'bill' | 'income' | 'truck' | 'holiday' | 'note'
export interface CalEvent {
  key: string
  date: string
  kind: EventKind
  title: string
  sub: string
  site?: SiteId
  item?: Item
  /** Payment id, for bills and income. */
  payment?: string
}
export const GROUPS = {
  projects: ['finish', 'late', 'stage'], money: ['wages', 'bill', 'income'], trucks: ['truck'], other: ['holiday', 'note'],
} satisfies Record<string, EventKind[]>
export type Group = keyof typeof GROUPS
export const groupOf = (k: EventKind) => (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as EventKind[]).includes(k))!

/** Every important date, worked out from the same records as the other screens. */
export function calendar(state: ops.State): CalEvent[] {
  const out: CalEvent[] = []
  for (const s of SITES) {
    for (const [date, what] of s.stages) out.push({ key: `${s.id}${date}`, date, kind: 'stage', title: what, sub: s.name, site: s.id })
    const f = ops.finishDate(state, s.id)
    out.push({
      key: `${s.id}-finish`, date: f.planned, kind: 'finish', title: `${s.name} handover`, site: s.id,
      sub: f.finished ? 'Finished' : f.late === null ? s.project : f.late > 0 ? `${s.project}. Heading for ${shortDate(f.likely!, true)}` : `${s.project}. On time`,
    })
    if (f.likely && f.late! > 0) out.push({ key: `${s.id}-late`, date: f.likely, kind: 'late', title: `${s.name} likely to finish`, sub: `${f.late} days after handover date`, site: s.id })
    for (const item of ITEMS) {
      const k = ops.stockAt(state, s.id, item)
      // Working days to calendar days: today is Saturday and Sunday is off.
      if (k) out.push({ key: `${s.id}-${item}`, date: addDays(TODAY, k.days + Math.ceil(k.days / 6)), kind: 'truck', title: `${item[0].toUpperCase()}${item.slice(1)} truck`, sub: s.name, site: s.id, item })
    }
  }
  for (const r of ops.cashbook(state).rows) {
    if (r.id === 'wages') out.push({ key: 'wages', date: TODAY, kind: 'wages', title: 'Weekly wages', sub: ops.rupees(r.amount) })
    if (CASH.coming.some((c) => c.id === r.id)) {
      out.push({ key: r.id, date: addDays(TODAY, r.inDays), kind: r.amount > 0 ? 'income' : 'bill', title: r.what, sub: `${r.amount > 0 ? '+' : ''}${ops.rupees(r.amount)}`, payment: r.id })
    }
  }
  const end = `${lastMonth(out)}-28`
  for (let d = addDays(TODAY, 7); d <= end; d = addDays(d, 7)) out.push({ key: `wages${d}`, date: d, kind: 'wages', title: 'Weekly wages', sub: 'Every Saturday' })
  for (const [date, name] of HOLIDAYS) out.push({ key: date, date, kind: 'holiday', title: name, sub: weekday(date) === 6 ? 'Holiday, on a Sunday' : 'Holiday' })
  state.forEach((a, i) => { if (a.event) out.push({ key: `note${i}`, date: a.event.date, kind: 'note', title: a.event.title, sub: a.event.site ? ops.site(a.event.site).name : 'Your date', site: a.event.site }) })
  const order: EventKind[] = ['holiday', 'finish', 'late', 'stage', 'note', 'wages', 'bill', 'income', 'truck']
  return out.sort((a, b) => a.date.localeCompare(b.date) || order.indexOf(a.kind) - order.indexOf(b.kind))
}

const lastMonth = (events: CalEvent[]) => events.reduce((m, e) => (e.date > m ? e.date : m), '2027-10-01').slice(0, 7)
/** First and last month worth showing. */
export const monthRange = (events: CalEvent[]) => ({ first: TODAY.slice(0, 7), last: lastMonth(events) })

/** Trucks on the same day read better as one line. */
export function withTrucksGrouped(events: CalEvent[]): CalEvent[] {
  const days = new Map<string, CalEvent[]>()
  for (const e of events) if (e.kind === 'truck') days.set(e.date, [...(days.get(e.date) ?? []), e])
  const seen = new Set<string>()
  return events.flatMap((e) => {
    if (e.kind !== 'truck' || days.get(e.date)!.length === 1) return [e]
    if (seen.has(e.date)) return []
    seen.add(e.date)
    const all = days.get(e.date)!
    return [{ ...e, key: `trucks${e.date}`, title: `${all.length} trucks`, sub: ops.listOf([...new Set(all.map((t) => t.sub))]) }]
  })
}

/** Months across the project chart, and where a date falls on it from 0 to 100. */
export function chartScale(events: CalEvent[]) {
  const { first, last } = monthRange(events)
  const months: string[] = []
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m)
  const start = TODAY, end = `${addMonths(last, 1)}-01`
  return { months, at: (date: string) => Math.min(100, Math.max(0, (daysBetween(start, date) / daysBetween(start, end)) * 100)) }
}
