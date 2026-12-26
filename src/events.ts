import { HOLIDAYS, NOTES, TODAY, toPayday, type Item, type SiteId , ITEM_NAME } from './data'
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
  for (const s of ops.sites(state)) {
    for (const [date, what] of s.stages) out.push({ key: `${s.id}${date}`, date, kind: 'stage', title: what, sub: s.name, site: s.id })
    const f = ops.finishDate(state, s.id)
    out.push({
      key: `${s.id}-finish`, date: s.handedOver || f.planned, kind: 'finish', title: s.handedOver ? `${s.name} handed over` : `${s.name} handover`, site: s.id,
      sub: f.finished ? 'Finished' : f.late === null ? s.project : f.late > 0 ? `${s.project}. Heading for ${shortDate(f.likely!, true)}` : `${s.project}. On time`,
    })
    if (f.likely && f.late! > 0) out.push({ key: `${s.id}-late`, date: f.likely, kind: 'late', title: `${s.name} likely to finish`, sub: `${f.late} days after handover date`, site: s.id })
    const stop = ops.stopped(state, s.id)
    if (stop) out.push({ key: `${s.id}-restart`, date: addDays(TODAY, ops.calendarDays(stop.days)), kind: 'stage', title: 'Work starts again', sub: `${s.name}, after ${stop.why.toLowerCase()}`, site: s.id })
    for (const item of ops.items(state)) {
      const k = ops.stockAt(state, s.id, item)
      if (k) out.push({ key: `${s.id}-${item}`, date: addDays(TODAY, ops.calendarDays(k.days)), kind: 'truck', title: `${ITEM_NAME[item]} truck`, sub: s.name, site: s.id, item })
    }
  }
  const payday = addDays(TODAY, toPayday())
  out.push({ key: 'wages', date: payday, kind: 'wages', title: 'Weekly wages', sub: ops.rupees(-ops.weeklyWages(state)) })
  for (const p of ops.payments(state)) {
    out.push({ key: p.id, date: addDays(TODAY, p.inDays), kind: p.amount > 0 ? 'income' : 'bill', title: p.what, sub: `${p.amount > 0 ? '+' : ''}${ops.rupees(p.amount)}`, payment: p.id })
  }
  const end = `${lastMonth(out)}-28`
  for (let d = addDays(payday, 7); d <= end; d = addDays(d, 7)) out.push({ key: `wages${d}`, date: d, kind: 'wages', title: 'Weekly wages', sub: 'Every Saturday' })
  for (const [date, name] of HOLIDAYS) out.push({ key: date, date, kind: 'holiday', title: name, sub: weekday(date) === 6 ? 'Holiday, on a Sunday' : 'Holiday' })
  ;[...NOTES, ...state.flatMap((a) => a.event ?? [])].forEach((n, i) => {
    out.push({ key: `note${i}`, date: n.date, kind: 'note', title: n.title, sub: (n.site && ops.site(state, n.site)?.name) ?? 'Your date', site: n.site })
  })
  const order: EventKind[] = ['holiday', 'finish', 'late', 'stage', 'note', 'wages', 'bill', 'income', 'truck']
  return out.sort((a, b) => a.date.localeCompare(b.date) || order.indexOf(a.kind) - order.indexOf(b.kind))
}

const lastMonth = (events: CalEvent[]) => events.reduce((m, e) => (e.date > m ? e.date : m), addDays(TODAY, 279)).slice(0, 7)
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
