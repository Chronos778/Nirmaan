import { addDays, addMonths, daysBetween, weekday } from './dates'
import type { Dataset, Past, PlaceId, Site, Trade, Worker } from './data'

/*
 * A made-up contractor, for trying the app and for the tests. A new company can start with this or with nothing.
 * It is written for one Saturday. `sampleFor` moves its dates to the day it is loaded.
 */
const DAY = '2026-12-26'

const need = (mason: number, bar: number, carpenter: number, electrician: number, plumber: number, helper: number) => ({
  mason, bar, carpenter, electrician, plumber, helper,
})

// In order along the Virar to Dahanu Road line.
const SITES: Site[] = [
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
/** Made-up attendance on them. Leave `past` out and the app says there is no record. */
const pastOf = (id: number) => DONE.flatMap((two, i): Past[] => {
  const p = two[((id * 7 + i * 3) % 5) >> 1]
  return p ? [{ ...p, came: Math.round(p.days * (0.98 - ((id * 37 + i * 11) % 13 + (id % 7 === 4 ? 13 : 0)) / 100)) }] : []
})

let nextId = 1
const WORKERS: Worker[] = crew.flatMap(([place, trade, names]) =>
  names.split(', ').map((raw) => {
    const present = !raw.endsWith(' -')
    const name = raw.replace(' -', '')
    const id = nextId++
    // Six-day week, Monday to Saturday. About one in nine missed a day.
    const daysThisWeek = 6 - (id % 9 === 0 ? 1 : 0) - (present ? 0 : 1)
    return { id, name, trade, also: SECOND_SKILL[name], place, present, daysThisWeek, past: pastOf(id), samplePast: true }
  }),
)

export const SAMPLE: Dataset = {
  name: 'Sample contractor data',
  today: DAY,
  now: 8 * 60 + 40,
  sites: SITES,
  workers: WORKERS,
  cash: {
    bank: 785000,
    coming: [
      { id: 'supplier', inDays: 2, what: 'Cement, steel bill', amount: -210000 },
      { id: 'hire', inDays: 3, what: 'Shuttering hire', amount: -64000 },
      { id: 'school', inDays: 4, what: 'School bill paid', amount: 650000 },
    ],
  },
  stakes: {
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
  },
}

const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7))

/** The same sample as if it were written on another working day. */
export function sampleFor(day: string): Dataset {
  const move = (d: string) => addDays(d, daysBetween(DAY, day)), months = monthsBetween(DAY, day)
  return {
    ...SAMPLE, today: day, now: undefined,
    sites: SITES.map((s) => ({
      ...s, finish: move(s.finish), started: s.started && `${addMonths(s.started.slice(0, 7), months)}${s.started.slice(7)}`,
      history: s.history?.map((h) => ({ ...h, month: addMonths(h.month, months) })), stages: s.stages.map(([d, what]) => [move(d), what] as [string, string]),
    })),
    workers: WORKERS.map((w) => ({ ...w, daysThisWeek: Math.min(w.daysThisWeek, weekday(day) + Number(w.present)) })),
  }
}
