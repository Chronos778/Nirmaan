// Core event-sourced action types, memoization helper, formatting utilities, and site lookups.
import { isStation, nearLine, nearestStation } from '../spot'
import { CAMP, ITEM_UNIT, STOPS, SITES, TODAY, TRADE_NAME, type Item, type Payment, type PlaceId, type Site, type SiteId, type Spot, type Trade, type Worker } from '../data'

export type AttendanceStatus = 'full' | 'half' | 'absent'
export interface Mark { workerId: number; present: boolean; status?: AttendanceStatus; otHours?: number }
export interface Move { workerId: number; from: PlaceId; to: SiteId; as: Trade; arrives: number; cost: number }
export interface Transfer { item: Item; from: SiteId; to: SiteId; qty: number; cost: number }
export interface Action {
  label: string
  moves: Move[]
  transfers: Transfer[]
  marks?: Mark[]
  reported?: SiteId
  need?: { site: SiteId; trade: Trade; more: number }
  delivery?: { site: SiteId; item: Item; days: number }
  used?: { site: SiteId; item: Item; qty: number }
  bought?: { site: SiteId; item: Item; qty: number }
  payment?: { id: string; days: number }
  /** Partial or full settlement of a scheduled bill/client payment today. */
  billPaid?: { id: string; amount: number }
  bill?: Payment
  expense?: { site: SiteId; kind: string; amount: number }
  event?: { date: string; title: string; site?: SiteId }
  progress?: { site: SiteId; done: number }
  /** Working days stopped, counting today. Zero means work has started again. */
  stop?: { site: SiteId; why: string; days: number }
  /** Where a site is, set or corrected today. */
  spot?: { site: SiteId; at: Spot }
  hired?: Worker[]
  opened?: Site
}
export type State = readonly Action[]
/** A saved change: who made it and when, and what no longer applied by the time it arrived. */
export interface Entry extends Action { id: string; by: string; at: number; lost?: string }
/** Two phones can add things at the same moment, so a running number would clash. */
const newId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000)
const add = (state: State, label: string, part: Partial<Action>): State => [...state, { label, moves: [], transfers: [], ...part }]

/**
 * Works something out once per list and remembers it. Every screen asks who is where hundreds of times, which took a slow
 * phone seconds by the end of a busy day. Safe only because a list is never changed in place: a change makes a new one.
 */
function once<T>(work: (state: State) => T) {
  const known = new WeakMap<State, T>()
  return (state: State): T => {
    if (!known.has(state)) known.set(state, work(state))
    return known.get(state)!
  }
}

// Words and numbers

/** A site from other records may not be named after a station. The maps need one, so take the nearest by pin, or by train time. */
const withStation = (s: Site): Site => isStation(s.stop ?? s.name) ? s : {
  ...s, stop: s.spot && nearLine(s.spot) ? nearestStation(s.spot) : STOPS.reduce((a, b) => (Math.abs(b[1] - s.railMin) < Math.abs(a[1] - s.railMin) ? b : a))[0],
}

/** Every site along the line, south to north, with any that started today. */
export const sites: (state: State) => readonly Site[] = once((state) => {
  const pins = new Map<SiteId, Spot>()
  for (const a of state) if (a.spot) pins.set(a.spot.site, a.spot.at)
  // Derive the station and travel time from the latest pin. Undo restores the previous route too.
  return [...SITES, ...state.flatMap((a) => a.opened ?? [])].map(withStation).map((s) => {
    const spot = pins.get(s.id)
    if (!spot) return s
    const moved = { ...s, spot, sampleSpot: false }
    const stop = nearestStation(spot)
    if (!nearLine(spot, stop) || stop === (s.stop ?? s.name)) return moved
    return { ...moved, stop, railMin: STOPS.find(([name]) => name === stop)![1] }
  }).sort((a, b) => a.railMin - b.railMin)
})
export const site = (state: State, id: SiteId): Site => sites(state).find((s) => s.id === id)!
/** Left to right on screen. The camp sits next to Palghar, where it is. */
export function places(state: State): PlaceId[] {
  const all = sites(state), ids: PlaceId[] = all.map((s) => s.id)
  ids.splice(all.filter((s) => s.railMin <= CAMP.railMin).length, 0, 'camp')
  return ids
}
export const placeName = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.at : site(state, id).name)
const railMin = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.railMin : site(state, id).railMin)
export const count = (n: number, t: Trade) => `${n} ${TRADE_NAME[t][n === 1 ? 0 : 1]}`
export const qty = (n: number, item: Item) => `${n.toLocaleString('en-IN')} ${ITEM_UNIT[item][n === 1 ? 0 : 1]}`
export const rupees = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
export const crore = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : rupees(n))
export const clock = (min: number) =>
  `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'am' : 'pm'}`
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Working day n from today (Saturday). 1 is Monday. */
export const workday = (n: number) => (n <= 0 ? 'today' : n <= 6 ? WEEK[n - 1] : `${WEEK[(n - 1) % 6]} after next`)
/** Working days from today as calendar days. Today is Saturday and Sunday is off. */
export const calendarDays = (n: number) => n + Math.ceil(n / 6)
/** Calendar day n from TODAY. After a week it names the month, so "Sat 9" can't mean two days. */
export const dateLabel = (n: number) => {
  if (n === 0) return 'Today'
  const [y, m, day] = TODAY.split('-').map(Number)
  const d = new Date(y, m - 1, day + n)
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()}${n > 7 ? ` ${d.toLocaleDateString('en-GB', { month: 'short' })}` : ''}`
}

export const dayCount = (n: number) => `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`
export { add, newId, once, railMin }
