import { isStation, kmBetween, nearLine, nearestStation, stationAt, toSpot } from '../../maps/spot'
import { CAMP, ITEM_UNIT, STOPS, SITES, TODAY, TRADE_NAME, type Contact, type Item, type Material, type Payment, type PlaceId, type Site, type SiteId, type Spot, type Trade, type Worker, type Rates, type Costs } from '../data'
import { weekday } from '../dates'

/*
 * Everything that happens today is one entry in a list. Nothing is stored twice:
 * headcount, stock, wages and cash are always worked out from the records plus this list,
 * so every screen agrees, and undo is just dropping the last entry.
 */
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
  /** The first time a material comes to a site, also how much goes in a day and the working days until the next truck. */
  bought?: { site: SiteId; item: Item; qty: number; perDay?: number; days?: number }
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
  /** What a site is working on today. */
  work?: { site: SiteId; text: string }
  /** What the bank really held this morning, when it differs from the records. */
  bank?: { amount: number }
  /** What each trade is paid a day, from this week's wages on. */
  rates?: Rates
  costs?: Costs
  /** Money given to a worker ahead of wages. */
  advance?: { workerId: number; amount: number }
  /** Someone's last day. They stay on the list until Saturday's wages are paid. */
  left?: { workerId: number }
  hired?: Worker[]
  opened?: Site
  /** The office corrects a site. `need` replaces the planned crew, including changes made earlier today. */
  editSite?: { id: SiteId; name?: string; project?: string; finish?: string; budget?: number; need?: Record<Trade, number>; handedOver?: string }
  /** A site taken off the books. Its name is still found for what was recorded before. */
  closed?: { site: SiteId }
  editWorker?: { id: number; name?: string; trade?: Trade; phone?: string; rate?: number }
  /** Added by mistake. Someone who really worked leaves through `left`, so they are still paid. */
  removed?: { workerId: number }
  /** A material or a contact as it now stands, new or changed. */
  material?: Material
  contact?: Contact
}
export type State = readonly Action[]
/** A saved change: who made it and when, and what no longer applied by the time it arrived. */
export interface Entry extends Action { id: string; by: string; at: number; lost?: string; /** Made by the person signed in. */ own?: boolean }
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
/** "alibag" typed in a hurry still reads as a name. */
const named = (s: Site): Site => (/^[a-z]/.test(s.name) ? { ...s, name: s.name[0].toUpperCase() + s.name.slice(1) } : s)
const withStation = (s: Site): Site => isStation(s.stop ?? s.name) ? s : {
  ...s, stop: s.spot && nearLine(s.spot) ? nearestStation(s.spot) : STOPS.reduce((a, b) => (Math.abs(b[1] - s.railMin) < Math.abs(a[1] - s.railMin) ? b : a))[0],
}

/** Every site along the line, south to north, with any that started today. */
const allSites: (state: State) => readonly Site[] = once((state) => {
  const pins = new Map<SiteId, Spot>()
  const work = new Map<SiteId, string>()
  for (const a of state) {
    if (a.spot) pins.set(a.spot.site, a.spot.at)
    if (a.work) work.set(a.work.site, a.work.text)
  }
  // Derive the station and travel time from the latest pin. Undo restores the previous route too.
  return [...SITES, ...state.flatMap((a) => a.opened ?? [])].map(named).map(withStation).map((site) => {
    const s = state.reduce((out, a) => {
      if (a.editSite?.id !== out.id) return out
      const { id: _, name, ...rest } = a.editSite
      // A new name must not move a site that was placed by its old one.
      return { ...out, ...rest, ...(name ? { name, marathi: '', stop: out.stop ?? out.name } : {}) }
    }, work.has(site.id) ? { ...site, today: work.get(site.id)! } : site)
    const spot = pins.get(s.id)
    if (!spot) return s
    const moved = { ...s, spot, sampleSpot: false }
    const stop = nearestStation(spot)
    if (!nearLine(spot, stop) || stop === (s.stop ?? s.name)) return moved
    return { ...moved, stop, railMin: STOPS.find(([name]) => name === stop)![1] }
  }).sort((a, b) => a.railMin - b.railMin)
})
const open: (state: State) => readonly Site[] = once((state) => {
  const closed = new Set(state.flatMap((a) => a.closed?.site ?? []))
  return allSites(state).filter((s) => !closed.has(s.id))
})
/** The sites in use. */
export const sites: (state: State) => readonly Site[] = once((state) => open(state).filter((s) => !s.hidden))
/** The sites still being built, where people can be sent. */
export const working = (state: State) => sites(state).filter((s) => !s.handedOver)
/** A site a change may name, including one this person is only told the name of. */
export const isSite = (state: State, id: SiteId) => open(state).some((s) => s.id === id)
export const site = (state: State, id: SiteId): Site => allSites(state).find((s) => s.id === id)!
/** Left to right on screen. The camp sits next to Palghar, where it is. */
export function places(state: State): PlaceId[] {
  const all = sites(state), ids: PlaceId[] = all.map((s) => s.id)
  ids.splice(all.filter((s) => s.railMin <= CAMP.railMin).length, 0, 'camp')
  return ids
}
export const placeName = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.at : site(state, id).name)
const railMin = (state: State, id: PlaceId) => (id === 'camp' ? CAMP.railMin : site(state, id).railMin)
/** Further than this and people or material can't get there the same day. */
export const SAME_DAY = 240
const where = (s: Site) => s.spot ?? toSpot(...(stationAt(s.stop ?? s.name) as [number, number]))
/** Roads run about a third longer than the straight line, at about 35 km an hour. */
const byRoad = (a: Site, b: Site) => Math.round((kmBetween(where(a), where(b)) * 1.3 / 35) * 60)
/** The labour camp has no pin, so it counts as being with the company's biggest group of sites. */
const campSite = once((state) => {
  const all = sites(state), near = (s: Site) => all.filter((x) => byRoad(s, x) <= SAME_DAY).length
  return all.reduce<Site | undefined>((best, s) => (!best || near(s) > near(best) ? s : best), undefined)
})
/** Minutes between two places. By local train along the sample coast, and by road distance anywhere else in India. */
export function travelMin(state: State, from: PlaceId, to: PlaceId) {
  if (from === to) return 0
  const a = from === 'camp' ? undefined : site(state, from), b = to === 'camp' ? undefined : site(state, to)
  const away = (s?: Site) => !!s?.spot && !nearLine(s.spot)
  if (!away(a) && !away(b)) return Math.abs(railMin(state, from) - railMin(state, to))
  if (a && b) return byRoad(a, b)
  const home = campSite(state)
  return home ? Math.max(30, byRoad(home, (a ?? b)!)) : 30
}
export const count = (n: number, t: Trade) => `${n} ${TRADE_NAME[t][n === 1 ? 0 : 1]}`
export const qty = (n: number, item: Item) => `${n.toLocaleString('en-IN')} ${ITEM_UNIT[item][n === 1 ? 0 : 1]}`
export const rupees = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
export const crore = (n: number) => (n >= 1e7 ? `₹${(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} lakh` : rupees(n))
export const clock = (min: number): string => {
  const days = Math.floor(min / 1440), m = min % 1440
  return `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}${days ? `, ${days} ${days === 1 ? 'day' : 'days'} later` : ''}`
}
export const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** The working day n days from today. On a Saturday, 1 is Monday. */
export const workday = (n: number) => (n <= 0 ? 'today' : `${WEEK[(weekday(TODAY) + n) % 6]}${n > 6 ? ' after next' : ''}`)
/** Working days from today as calendar days. Sunday is off. */
export const calendarDays = (n: number) => n + Math.floor((weekday(TODAY) + n) / 6)
/** Calendar day n from TODAY. After a week it names the month, so "Sat 9" can't mean two days. */
export const dateLabel = (n: number) => {
  if (n === 0) return 'Today'
  const [y, m, day] = TODAY.split('-').map(Number)
  const d = new Date(y, m - 1, day + n)
  return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()}${n > 7 ? ` ${d.toLocaleDateString('en-GB', { month: 'short' })}` : ''}`
}

export const dayCount = (n: number) => `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`

export { add, newId, once, railMin }
