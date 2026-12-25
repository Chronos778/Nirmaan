// Sample contractor data. Replace this file with the organiser's records:
// everything on screen is worked out from what is here.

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

/** Rupees per day. */
export const DAY_RATE: Record<Trade, number> = {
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
export type Item = (typeof ITEMS)[number]
export const ITEM_NAME: Record<Item, string> = { cement: 'Cement', steel: 'Steel', blocks: 'Blocks' }
export const ITEM_UNIT: Record<Item, [one: string, many: string]> = {
  cement: ['bag', 'bags'], steel: ['kg', 'kg'], blocks: ['block', 'blocks'],
}
/** `days` is working days until the next truck. Sunday is off. */
export interface Stock { have: number; perDay: number; days: number }

/** A site id from sample records, a site added while running, or an imported dataset. */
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
}

const need = (mason: number, bar: number, carpenter: number, electrician: number, plumber: number, helper: number) => ({
  mason, bar, carpenter, electrician, plumber, helper,
})

// In order along the Virar to Dahanu Road line.
const DEFAULT_SITES: Site[] = [
  {
    id: 'virar', name: 'Virar', marathi: 'विरार', project: 'Flats, second floor', today: 'Slab pour at 2\u00a0pm', railMin: 0, sampleSpot: true, spot: [19.45844, 72.79784],
    need: need(5, 8, 6, 1, 1, 8), attendance: { by: 'Ganesh Patil', at: '8:12' },
    kind: 'flats', workDone: 46, planned: 52, finish: '2027-06-30', started: '2026-06-08',
    history: [
      { month: '2026-06', built: 4, spent: 1400000, crew: need(2, 2, 2, 0, 0, 10), what: 'Foundation pits dug', photo: '/sites/virar-2026-06.jpg' },
      { month: '2026-07', built: 9, spent: 2900000, crew: need(3, 6, 4, 0, 0, 9), what: 'Footings cast, slowed by rain', photo: '/sites/virar-2026-07.jpg' },
      { month: '2026-08', built: 16, spent: 4800000, crew: need(4, 7, 5, 0, 1, 8), what: 'Ground floor columns', photo: '/sites/virar-2026-08.jpg' },
      { month: '2026-09', built: 24, spent: 6800000, crew: need(4, 8, 7, 1, 1, 8), what: 'Shuttering for the first slab', photo: '/sites/virar-2026-09.jpg' },
      { month: '2026-10', built: 33, spent: 9100000, crew: need(5, 8, 6, 1, 1, 8), what: 'First slab done', photo: '/sites/virar-2026-10.jpg' },
      { month: '2026-11', built: 41, spent: 11500000, crew: need(6, 7, 6, 1, 1, 8), what: 'First floor walls', photo: '/sites/virar-2026-11.jpg' },
    ],
    stages: [['2026-12-26', 'Second floor slab'], ['2027-01-16', 'Third floor slab'], ['2027-02-13', 'Fourth floor slab'], ['2027-03-31', 'Roof slab'], ['2027-05-31', 'Plaster done']],
    budget: 24000000, spent: 13200000, received: 15000000,
    stock: { cement: { have: 140, perDay: 45, days: 2 }, steel: { have: 5200, perDay: 1400, days: 3 }, blocks: { have: 1800, perDay: 450, days: 2 } },
  },
  {
    id: 'saphale', name: 'Saphale', marathi: 'सफाळे', project: 'ZP school, first floor', today: 'Block walls', railMin: 20, sampleSpot: true, spot: [19.57371, 72.81118],
    need: need(6, 2, 2, 1, 1, 7), attendance: { by: 'Sunita Raut', at: '8:20' },
    kind: 'school', workDone: 61, planned: 60, finish: '2027-04-15', started: '2026-07-13',
    history: [
      { month: '2026-07', built: 5, spent: 450000, crew: need(2, 1, 1, 0, 0, 7), what: 'Foundation pits dug' },
      { month: '2026-08', built: 15, spent: 1400000, crew: need(3, 3, 3, 0, 0, 7), what: 'Footings cast' },
      { month: '2026-09', built: 27, spent: 2500000, crew: need(4, 3, 3, 0, 0, 7), what: 'Ground floor columns' },
      { month: '2026-10', built: 41, spent: 3700000, crew: need(6, 3, 3, 1, 1, 7), what: 'Ground floor slab done' },
      { month: '2026-11', built: 53, spent: 4750000, crew: need(7, 2, 2, 1, 1, 7), what: 'Ground floor plaster' },
    ],
    stages: [['2027-01-09', 'First floor slab'], ['2027-02-06', 'Roof slab'], ['2027-03-13', 'Plaster done']],
    budget: 9500000, spent: 5510000, received: 5200000,
    stock: { cement: { have: 40, perDay: 35, days: 2 }, steel: { have: 900, perDay: 200, days: 3 }, blocks: { have: 2600, perDay: 700, days: 3 } },
  },
  {
    id: 'palghar', name: 'Palghar', marathi: 'पालघर', project: 'Office building', today: 'Stair plaster', railMin: 36, sampleSpot: true, spot: [19.70352, 72.78118],
    need: need(6, 1, 1, 2, 3, 6), attendance: { by: 'Imran Shaikh', at: '8:05' },
    kind: 'office', workDone: 78, planned: 80, finish: '2027-02-20', started: '2026-05-15',
    history: [
      { month: '2026-05', built: 4, spent: 600000, crew: need(2, 2, 2, 0, 0, 8), what: 'Foundation pits dug' },
      { month: '2026-06', built: 11, spent: 1800000, crew: need(3, 5, 4, 0, 0, 8), what: 'Footings and columns' },
      { month: '2026-07', built: 19, spent: 3100000, crew: need(3, 6, 5, 1, 0, 7), what: 'First slab done' },
      { month: '2026-08', built: 30, spent: 4800000, crew: need(4, 6, 6, 1, 1, 7), what: 'Second and third slabs' },
      { month: '2026-09', built: 42, spent: 6600000, crew: need(5, 6, 6, 1, 1, 7), what: 'Roof slab done' },
      { month: '2026-10', built: 55, spent: 8600000, crew: need(7, 2, 3, 2, 2, 7), what: 'Block walls' },
      { month: '2026-11', built: 68, spent: 10600000, crew: need(7, 1, 1, 2, 3, 6), what: 'Outside plaster, first windows' },
    ],
    stages: [['2027-01-02', 'Stair plaster done'], ['2027-01-16', 'Bathrooms done'], ['2027-02-06', 'Painting done']],
    budget: 16000000, spent: 12320000, received: 12800000,
    stock: { cement: { have: 90, perDay: 25, days: 3 }, steel: { have: 400, perDay: 60, days: 4 }, blocks: { have: 500, perDay: 80, days: 5 } },
  },
  {
    id: 'boisar', name: 'Boisar', marathi: 'बोईसर', project: 'MIDC factory shed', today: 'Footings F9 to F14', railMin: 48, sampleSpot: true, spot: [19.7906, 72.73933],
    need: need(3, 5, 4, 0, 0, 6), attendance: { by: 'Prakash Sahu', at: '8:31' },
    kind: 'shed', workDone: 22, planned: 20, finish: '2027-09-30', started: '2026-10-17',
    history: [
      { month: '2026-10', built: 5, spent: 420000, crew: need(1, 2, 2, 0, 0, 6), what: 'Plot cleared, pits marked' },
      { month: '2026-11', built: 14, spent: 1300000, crew: need(3, 5, 4, 0, 0, 6), what: 'Footings F1 to F8' },
    ],
    stages: [['2026-12-31', 'Footings F9 to F14'], ['2027-01-23', 'Columns up'], ['2027-02-27', 'Steel frame up'], ['2027-04-30', 'Roof sheets on'], ['2027-07-30', 'Floor done']],
    budget: 11000000, spent: 2090000, received: 3000000,
    stock: { cement: { have: 180, perDay: 20, days: 5 }, steel: { have: 6800, perDay: 1100, days: 4 } },
  },
  {
    id: 'dahanu', name: 'Dahanu', marathi: 'डहाणू', project: 'Health centre', today: 'Wiring, fittings', railMin: 72, sampleSpot: true, spot: [19.98889, 72.72821],
    need: need(2, 0, 1, 3, 2, 4), attendance: null,
    kind: 'clinic', workDone: 90, planned: 97, finish: '2027-01-09', started: '2025-10-01',
    history: [
      { month: '2025-10', built: 5, spent: 350000, crew: need(1, 1, 1, 0, 0, 5), what: 'Foundation pits dug' },
      { month: '2025-11', built: 12, spent: 800000, crew: need(2, 2, 1, 0, 0, 5), what: 'Footings cast' },
      { month: '2025-12', built: 19, spent: 1300000, crew: need(2, 2, 2, 0, 0, 5), what: 'Plinth done' },
      { month: '2026-01', built: 26, spent: 1800000, crew: need(3, 2, 2, 0, 0, 5), what: 'Columns' },
      { month: '2026-02', built: 33, spent: 2300000, crew: need(3, 2, 2, 0, 1, 5), what: 'Block walls' },
      { month: '2026-03', built: 40, spent: 2800000, crew: need(3, 2, 3, 1, 1, 5), what: 'Roof shuttering' },
      { month: '2026-04', built: 47, spent: 3300000, crew: need(3, 2, 3, 1, 1, 5), what: 'Roof slab done' },
      { month: '2026-05', built: 54, spent: 3800000, crew: need(4, 0, 1, 1, 1, 5), what: 'Inside walls' },
      { month: '2026-06', built: 59, spent: 4200000, crew: need(3, 0, 1, 1, 1, 4), what: 'Roof made waterproof' },
      { month: '2026-07', built: 63, spent: 4550000, crew: need(2, 0, 1, 1, 1, 4), what: 'Inside plaster, slowed by rain' },
      { month: '2026-08', built: 68, spent: 4900000, crew: need(3, 0, 1, 1, 1, 4), what: 'Inside plaster' },
      { month: '2026-09', built: 74, spent: 5300000, crew: need(3, 0, 1, 2, 2, 4), what: 'Outside plaster' },
      { month: '2026-10', built: 80, spent: 5750000, crew: need(3, 0, 1, 2, 2, 4), what: 'Floor tiles' },
      { month: '2026-11', built: 86, spent: 6150000, crew: need(2, 0, 1, 3, 2, 4), what: 'Painting, doors and windows' },
    ],
    stages: [['2026-12-29', 'Wiring done'], ['2027-01-02', 'Fittings done'], ['2027-01-05', 'Government inspection']],
    budget: 6800000, spent: 6460000, received: 6200000,
    stock: { cement: { have: 30, perDay: 5, days: 5 } },
  },
]

/** Workers with no site today stay here. */
export const CAMP = { id: 'camp' as const, name: 'Not placed', at: 'Palghar labour camp', railMin: 36 }

/** Stations a new site can be near, with minutes by local train from Virar. Approximate. */
export const STOPS: [name: string, railMin: number][] = [
  ['Virar', 0], ['Vaitarna', 10], ['Saphale', 20], ['Kelve Road', 28], ['Palghar', 36], ['Umroli', 42], ['Boisar', 48], ['Vangaon', 60], ['Dahanu', 72],
]
export const KIND_NAME: Record<Site['kind'], string> = { flats: 'Flats', school: 'School', office: 'Office', shed: 'Factory shed', clinic: 'Health centre' }

/** What happens if a trade stays short. Anything not listed gets a general line. */
export const STAKES: Record<string, { by: number; risk: string; cost: number }> = {
  'virar:bar': {
    by: 12 * 60,
    risk: 'No steel by noon, no pour. ₹18,500 lost.',
    cost: 18500,
  },
  'palghar:mason': {
    by: 13 * 60,
    risk: 'Stairs run into Monday, painters wait.',
    cost: 0,
  },
}

/** A finished project someone worked on: the days the site was open, and how many of those they came. */
export interface Past { name: string; kind: Site['kind']; from: string; to: string; days: number; came: number }

export interface Worker {
  id: number
  name: string
  trade: Trade
  also?: Trade
  place: PlaceId
  present: boolean
  daysThisWeek: number
  /** Latest first. Left out for someone new. */
  past?: Past[]
  samplePast?: boolean
}

const crew: [PlaceId, Trade, string][] = [
  ['virar', 'mason', 'Ramesh Yadav, Santosh Gupta, Abdul Rehman, Vilas Jadhav, Birju Prasad'],
  ['virar', 'bar', 'Dinesh Mahto, Salim Ansari, Raju Bind, Kishor Mandal, Manoj Paswan, Tapan Das, Pintu Rajbhar -, Ashok Ram -'],
  ['virar', 'carpenter', 'Nandlal Vishwakarma, Shyam Sutar, Jitendra Sharma, Harish Suthar, Mohan Rana, Rafiq Khan'],
  ['virar', 'electrician', 'Nilesh Gawde'],
  ['virar', 'plumber', 'Sanjay More'],
  ['virar', 'helper', 'Sonu Kumar, Lakshmi Bhoye, Kalu Vartha, Mangal Dhodi, Deepak Nishad, Rekha Wagh, Arjun Hembram, Vicky Sonkar'],
  ['saphale', 'mason', 'Baban Thakre, Gopal Behera, Yusuf Sheikh, Anil Chaudhary, Suresh Pal, Mahadev Kini'],
  ['saphale', 'bar', 'Bablu Mahto, Chandan Sah'],
  ['saphale', 'carpenter', 'Ravi Panchal, Dhiraj Mistry'],
  ['saphale', 'electrician', 'Amol Tandel'],
  ['saphale', 'plumber', 'Joseph Dmello'],
  ['saphale', 'helper', 'Savita Padvi, Raghu Dubla, Sunil Katela, Nirmala Vangad, Guddu Verma, Kiran Barad, Ganpat Lilka, Jyoti Umbarsada, Pappu Saroj -'],
  ['palghar', 'mason', 'Shankar Naik, Hari Swain, Iqbal Qureshi, Dattu Pawar, Bhola Nath, Vinod Kewat -'],
  ['palghar', 'bar', 'Rakesh Nonia, Subhash Mondal'],
  ['palghar', 'carpenter', 'Tukaram Sutar'],
  ['palghar', 'electrician', 'Sachin Meher, Faizan Siddiqui'],
  ['palghar', 'plumber', 'Naresh Solanki, Umesh Patil, Bharat Parmar'],
  ['palghar', 'helper', 'Sita Ravte, Mukesh Chauhan, Dilip Gavit, Anita Dongarkar, Rahul Bharti, Bhim Oraon'],
  ['boisar', 'mason', 'Kashinath Jena, Tulsi Sahani, Prabhakar Raut'],
  ['boisar', 'bar', 'Montu Sheikh, Upendra Singh, Laxman Murmu, Jagdish Bind, Sudhir Barman'],
  ['boisar', 'carpenter', 'Om Vishwakarma, Hemant Mestry, Kailash Jangid, Bikash Sutradhar'],
  ['boisar', 'helper', 'Sandip Kharpade, Munna Harijan, Asha Kurkute, Ratan Tudu, Govind Boda, Champa Dalvi'],
  ['dahanu', 'mason', 'Devji Machhi, Ismail Pathan'],
  ['dahanu', 'carpenter', 'Paresh Mistry'],
  ['dahanu', 'electrician', 'Tejas Churi, Rohit Dubey, Wasim Mansuri'],
  ['dahanu', 'plumber', 'Kamlesh Rathod, Ajit Save'],
  ['dahanu', 'helper', 'Lahanu Kom, Vandana Hadal, Shiva Ghatal, Rupesh Karbat'],
  ['camp', 'mason', 'Madan Biswas, Eknath Shinde'],
  ['camp', 'electrician', 'Akshay Pagdhare'],
  ['camp', 'helper', 'Raju Besra'],
]

const SECOND_SKILL: Record<string, Trade> = {
  'Raju Besra': 'bar',
  'Jyoti Umbarsada': 'mason',
  'Shyam Sutar': 'bar',
  'Hari Swain': 'plumber',
}

/** Finished projects, latest first, two going on at a time. */
const DONE: Omit<Past, 'came'>[][] = [
  [{ name: 'Vasai Road flats', kind: 'flats', from: '2025-06', to: '2026-04', days: 262 }, { name: 'Vangaon health centre', kind: 'clinic', from: '2025-06', to: '2026-02', days: 205 }],
  [{ name: 'Naigaon offices', kind: 'office', from: '2024-08', to: '2025-05', days: 238 }, { name: 'Kelve Road school', kind: 'school', from: '2024-08', to: '2025-05', days: 226 }],
  [{ name: 'Nalasopara flats', kind: 'flats', from: '2023-10', to: '2024-07', days: 241 }, { name: 'Umroli godown', kind: 'shed', from: '2023-12', to: '2024-07', days: 198 }],
]
/** Made-up attendance on them. Put the organiser's here instead, or leave `past` out and the app says there is no record. */
const pastOf = (id: number) => DONE.flatMap((two, i): Past[] => {
  const p = two[((id * 7 + i * 3) % 5) >> 1]
  return p ? [{ ...p, came: Math.round(p.days * (0.98 - ((id * 37 + i * 11) % 13 + (id % 7 === 4 ? 13 : 0)) / 100)) }] : []
})

let nextId = 1
const DEFAULT_WORKERS: Worker[] = crew.flatMap(([place, trade, names]) =>
  names.split(', ').map((raw) => {
    const present = !raw.endsWith(' -')
    const name = raw.replace(' -', '')
    const id = nextId++
    // Six-day week, Monday to Saturday. About one in nine missed a day.
    const daysThisWeek = 6 - (id % 9 === 0 ? 1 : 0) - (present ? 0 : 1)
    return { id, name, trade, also: SECOND_SKILL[name], place, present, daysThisWeek, past: pastOf(id), samplePast: true }
  }),
)

const DEFAULT_NOW = 8 * 60 + 40
const DEFAULT_TODAY = '2026-12-26'

/** Money due in (above zero) or out (below zero). `inDays` counts calendar days from today. */
export interface Payment { id: string; inDays: number; what: string; amount: number; site?: SiteId }
const DEFAULT_CASH: { bank: number; coming: Payment[] } = {
  bank: 785000,
  coming: [
    { id: 'supplier', inDays: 2, what: 'Cement, steel bill', amount: -210000 },
    { id: 'hire', inDays: 3, what: 'Shuttering hire', amount: -64000 },
    { id: 'school', inDays: 4, what: 'School bill paid', amount: 650000 },
  ],
}

export interface Dataset {
  /** Which import this is, given by the server so every screen can tell if it has the same one. */
  id?: string
  name?: string
  today?: string
  now?: number
  sites: Site[]
  workers: Worker[]
  cash: { bank: number; coming: Payment[] }
}

const DATASET_KEY = 'nirmaan-custom-dataset'
const CLOCK_KEY = 'nirmaan-live-clock'

function loadCustomDataset(): Dataset | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(DATASET_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Dataset
    if (!parsed || !Array.isArray(parsed.sites) || !Array.isArray(parsed.workers) || !parsed.cash) return null
    return parsed
  } catch { return null }
}

function isLiveClock(): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(CLOCK_KEY) === '1' } catch { return false }
}

const custom = loadCustomDataset()
export const HAS_CUSTOM_DATA = !!custom
/** Empty for the sample records. */
export const DATASET_ID = custom ? custom.id ?? 'unshared' : ''
export const LIVE_CLOCK = isLiveClock()

export function saveCustomDataset(pack: Dataset) {
  localStorage.setItem(DATASET_KEY, JSON.stringify(pack))
}
export function clearCustomDataset() {
  localStorage.removeItem(DATASET_KEY)
}
export function setLiveClock(on: boolean) {
  localStorage.setItem(CLOCK_KEY, on ? '1' : '0')
}

export const SITES: Site[] = custom?.sites ?? DEFAULT_SITES
export const WORKERS: Worker[] = custom?.workers ?? DEFAULT_WORKERS
export const CASH: { bank: number; coming: Payment[] } = custom?.cash ?? DEFAULT_CASH

const nowDate = () => new Date()
const pad2 = (n: number) => String(n).padStart(2, '0')
const liveToday = () => { const d = nowDate(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` }
const liveMinutes = () => { const d = nowDate(); return d.getHours() * 60 + d.getMinutes() }

export const TODAY = LIVE_CLOCK ? liveToday() : (custom?.today ?? DEFAULT_TODAY)
export const NOW = LIVE_CLOCK ? liveMinutes() : (custom?.now ?? DEFAULT_NOW)
export const DATE = (() => {
  const [y, m, d] = TODAY.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
})()
export const DATE_SHORT = (() => {
  const [y, m, d] = TODAY.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
})()
export const DATASET_NAME = custom?.name ?? 'Sample contractor data'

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

/** Maharashtra holidays that stop most sites. Festival dates follow the published 2027 lists. */
export const HOLIDAYS: [date: string, name: string][] = [
  ['2027-01-26', 'Republic Day'], ['2027-02-19', 'Shivaji Jayanti'], ['2027-03-22', 'Holi'], ['2027-03-26', 'Good Friday'],
  ['2027-04-07', 'Gudi Padwa'], ['2027-04-14', 'Ambedkar Jayanti'], ['2027-05-01', 'Maharashtra Day'], ['2027-05-17', 'Bakri Eid'],
  ['2027-08-15', 'Independence Day'], ['2027-09-04', 'Ganesh Chaturthi'], ['2027-10-02', 'Gandhi Jayanti'], ['2027-10-09', 'Dussehra'], ['2027-10-29', 'Diwali'],
]

/** Optional worker photos shipped with the app, by full name: 'Ramesh Yadav': '/workers/ramesh-yadav.jpg'. */
export const WORKER_PHOTOS: Record<string, string | undefined> = {}
