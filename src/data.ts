/*
 * What the app knows before today's changes: fixed facts about trades and materials, and the company's own records.
 * The records come from the server when someone signs in. `load` puts them in place, and everything on screen is worked
 * out from them.
 */
import { weekday } from './dates'

export const TRADES = ['mason', 'bar', 'carpenter', 'electrician', 'plumber', 'helper'] as const
export type Trade = (typeof TRADES)[number]

export const TRADE_NAME: Record<Trade, [one: string, many: string]> = {
  mason: ['mason', 'masons'],
  bar: ['bar bender', 'bar benders'],
  carpenter: ['carpenter', 'carpenters'],
  electrician: ['electrician', 'electricians'],
  plumber: ['plumber', 'plumbers'],
  helper: ['helper', 'helpers'],
}

export type Rates = Record<Trade, number>
/** Rupees per day until the contractor sets their own. */
export const USUAL_RATE: Rates = {
  mason: 900,
  bar: 850,
  carpenter: 900,
  electrician: 950,
  plumber: 900,
  helper: 600,
}

/** Hard hat colour worn by each trade. */
export const HAT: Record<Trade, string> = {
  mason: '#8a94a0',
  bar: '#d8432b',
  carpenter: '#2f8f4e',
  electrician: '#2468d6',
  plumber: '#7a5a3c',
  helper: '#f2b100',
}

export const ITEMS = ['cement', 'steel', 'blocks'] as const
/** One of the three above, or the id of a material the company added. */
export type Item = string
export const ITEM_NAME: Record<Item, string> = { cement: 'Cement', steel: 'Steel', blocks: 'Blocks' }
export const ITEM_UNIT: Record<Item, [one: string, many: string]> = {
  cement: ['bag', 'bags'], steel: ['kg', 'kg'], blocks: ['block', 'blocks'],
}
/** A material the company added. `unit` is what it is counted in, such as bags or litres. */
export interface Material { id: Item; name: string; unit: string; removed?: boolean }
export const nameMaterial = (m: Material) => { ITEM_NAME[m.id] = m.name; ITEM_UNIT[m.id] = [m.unit.replace(/([^s])s$/, '$1'), m.unit] }
/** A supplier, or someone of a trade the contractor can ring for work. */
export interface Contact { id: string; name: string; phone: string; kind: 'supplier' | 'trade'; items?: Item[]; work?: string; removed?: boolean }
/** `days` is working days until the next truck. Sunday is off. */
export interface Stock { have: number; perDay: number; days: number }

/** Any text, made when a site is added. */
export type SiteId = string
export type PlaceId = SiteId | 'camp'

/** One past month: percent built and rupees spent by its end, and the usual crew on a day. */
export interface Month { month: string; built: number; spent: number; crew: Record<Trade, number>; what: string; photo?: string }

/** Latitude and longitude, in the order Google Maps shows them. */
export type Spot = [lat: number, lng: number]

export interface Site {
  id: SiteId
  name: string
  /** As written on the station board. */
  marathi: string
  project: string
  today: string
  /** Minutes by local train from Virar. Approximate. */
  railMin: number
  /** Nearest station, from STOPS, for a site that isn't named after its own. */
  stop?: string
  /** Exactly where it is. Left out until someone sets it. */
  spot?: Spot
  sampleSpot?: boolean
  need: Record<Trade, number>
  /** Who sent this morning's attendance, or null if nothing has arrived. */
  attendance: { by: string; at: string } | null
  kind: 'flats' | 'school' | 'office' | 'shed' | 'clinic'
  /** Percent built, and percent that should be built by now. */
  workDone: number
  planned: number
  /** Optional photo shipped with the app, such as '/sites/virar.jpg' for public/sites/virar.jpg. */
  photo?: string
  /** Agreed handover date. */
  finish: string
  /** Where the plan stood when the site was added. The planned percent moves on in a straight line from here to handover. */
  planFrom?: { date: string; planned: number }
  /** Still stopped from an earlier day, and for how many working days counting today. */
  paused?: { why: string; days: number }
  /** Day work started and what each full month since then looked like. Left out for a site that starts today. */
  started?: string
  history?: Month[]
  /** Dated stages between now and handover. */
  stages: [date: string, what: string][]
  budget: number
  spent: number
  /** Paid by the client so far. */
  received: number
  stock: Partial<Record<Item, Stock>>
  /** A supervisor is told only the name of a site that isn't theirs. It never shows in any list. */
  hidden?: boolean
  /** The day the finished building was given to the client. Its people are free from then. */
  handedOver?: string
}

/** Workers with no site today stay here. */
export const CAMP = { id: 'camp' as const, name: 'Not placed', at: 'the labour camp', railMin: 36 }

/** Stations a new site can be near, with minutes by local train from Virar. Approximate. */
export const STOPS: [name: string, railMin: number][] = [
  ['Virar', 0], ['Vaitarna', 10], ['Saphale', 20], ['Kelve Road', 28], ['Palghar', 36], ['Umroli', 42], ['Boisar', 48], ['Vangaon', 60], ['Dahanu', 72],
]
export const KIND_NAME: Record<Site['kind'], string> = { flats: 'Flats', school: 'School', office: 'Office', shed: 'Factory shed', clinic: 'Health centre' }

/** A finished project someone worked on: the days the site was open, and how many of those they came. */
export interface Past { name: string; kind: Site['kind']; from: string; to: string; days: number; came: number }

export interface Worker {
  id: number
  name: string
  /** This person's own day rate. Without one, the rate for their trade. */
  rate?: number
  /** Money given ahead of wages and not yet taken back out of them. */
  advance?: number
  /** Optional phone number for evening calls and direct dialling. */
  phone?: string
  trade: Trade
  also?: Trade
  place: PlaceId
  present: boolean
  daysThisWeek: number
  /** Overtime earned earlier this week and not paid yet, in rupees. */
  owed?: number
  /** Has left the company. Kept only until Saturday's wages are paid. */
  leaving?: boolean
  /** Latest first. Left out for someone new. */
  past?: Past[]
  samplePast?: boolean
}

/** Money due in (above zero) or out (below zero). `inDays` counts calendar days from today. */
export interface Payment { id: string; inDays: number; what: string; amount: number; site?: SiteId }
/** A date someone added to the calendar. */
export interface Note { date: string; title: string; site?: SiteId }
/** What happens if a trade stays short. Anything not listed gets a general line. */
export type Stakes = Record<string, { by: number; risk: string; cost: number }>

/** Travel pay for a short and a longer trip, and one tempo trip for material. */
export interface Costs { travelShort: number; travelLong: number; tempoTrip: number }
/** Who was where on a day that has closed. Filed in its own table by the server, not kept in the records. */
export interface DayRoll { day: string; rows: { id: string; name: string; trade: Trade; site: string; status: 'full' | 'half' | 'absent'; ot: number }[] }
/** One payment or receipt on a closed day. Money out is below zero. */
export interface LedgerRow { date: string; what: string; amount: number; site?: string; by?: string }
export interface Dataset {
  name?: string
  today?: string
  now?: number
  sites: Site[]
  workers: Worker[]
  cash: { bank: number; coming: Payment[] }
  notes?: Note[]
  stakes?: Stakes
  /** What this company pays per day. Any trade left out gets the usual rate. */
  rates?: Partial<Rates>
  materials?: Material[]
  contacts?: Contact[]
  ledger?: LedgerRow[]
  costs?: Partial<Costs>
  roll?: DayRoll[]
}

// The company's records. These names always point at what was loaded last.

export let MATERIALS: Material[] = []
export let CONTACTS: Contact[] = []
export let LEDGER: LedgerRow[] = []
export let COSTS: Partial<Costs> = {}
export let SITES: Site[] = []
export let WORKERS: Worker[] = []
export let CASH: Dataset['cash'] = { bank: 0, coming: [] }
export let NOTES: Note[] = []
export let STAKES: Stakes = {}
/** Rupees per day as of this morning. `ops.ratesOf` adds what was changed today. */
export let DAY_RATE: Rates = USUAL_RATE
export let DATASET_NAME = ''
/** The day the records are for. Always Monday to Saturday: Sunday is off, so Saturday's book stays open. */
export let TODAY = '2026-01-01'
/** Minutes since midnight. */
export let NOW = 0

/** The site clock, wherever the phone thinks it is. */
export function clockNow() {
  const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).split(':').map(Number)
  return (h % 24) * 60 + m
}
export function load(pack: Dataset) {
  SITES = pack.sites; WORKERS = pack.workers; CASH = pack.cash; NOTES = pack.notes ?? []; STAKES = pack.stakes ?? {}
  DATASET_NAME = pack.name ?? ''
  MATERIALS = pack.materials ?? []; CONTACTS = pack.contacts ?? []; LEDGER = pack.ledger ?? []; COSTS = pack.costs ?? {}
  MATERIALS.forEach(nameMaterial)
  DAY_RATE = { ...USUAL_RATE, ...pack.rates }
  TODAY = pack.today!; NOW = pack.now ?? clockNow()
}
/** Moves the clock on. Says whether the minute changed. */
export function tick() {
  const now = clockNow()
  if (now === NOW) return false
  NOW = now
  return true
}
const say = (o: Intl.DateTimeFormatOptions) => new Date(`${TODAY}T00:00:00Z`).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' })
export const dateLong = () => say({ weekday: 'long', day: 'numeric', month: 'long' })
export const dateShort = () => say({ weekday: 'short', day: 'numeric', month: 'short' })
/** Days until Saturday, when the week's wages are paid. Zero on Saturday. */
export const toPayday = () => 5 - weekday(TODAY)

export const EXPENSE_KINDS = ['Transport', 'Material', 'Tools', 'Food', 'Repair', 'Other'] as const
export const STOP_REASONS = ['Rain', 'Accident', 'No power', 'Inspection', 'Other'] as const

/** Assumptions used in every move. Shown to the user where they matter. */
export const RULES = {
  /** Minutes to pack up and reach the station at both ends. */
  getReadyMin: 25,
  /** Travel paid per worker: short hop up to 30 min, otherwise the longer rate. */
  travelShort: 100,
  travelLong: 150,
  tempoTrip: 1200,
  /** Days everyone is expected to work in a coming week, for wages not yet earned. */
  workWeek: 6,
}

/** Holidays kept across India that stop most sites. State holidays are not listed. Festival dates follow the 2027 calendar and can move with the moon. */
export const HOLIDAYS: [date: string, name: string][] = [
  ['2027-01-26', 'Republic Day'], ['2027-03-10', 'Id-ul-Fitr'], ['2027-03-22', 'Holi'], ['2027-03-26', 'Good Friday'],
  ['2027-04-14', 'Ambedkar Jayanti'], ['2027-05-01', 'Labour Day'], ['2027-05-17', 'Bakri Eid'], ['2027-08-15', 'Independence Day'],
  ['2027-08-25', 'Janmashtami'], ['2027-09-04', 'Ganesh Chaturthi'], ['2027-10-02', 'Gandhi Jayanti'], ['2027-10-09', 'Dussehra'],
  ['2027-10-29', 'Diwali'], ['2027-12-25', 'Christmas'],
]

/** Optional worker photos shipped with the app, by full name: 'Ramesh Yadav': '/workers/ramesh-yadav.jpg'. */
export const WORKER_PHOTOS: Record<string, string | undefined> = {}
