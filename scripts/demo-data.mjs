// Made-up company for trying the app on your own computer. None of these people, shops or numbers are real.
import { build } from 'esbuild'

export const ACCOUNTS = {
  contractor: { email: 'demo.contractor@example.test', password: 'demo-nirmaan-2026', name: 'Ganesh Patil' },
  supervisor: { email: 'demo.supervisor@example.test', password: 'demo-nirmaan-2026', name: 'Sunita Raut', sites: ['saphale'] },
  supervisor2: { email: 'demo.supervisor2@example.test', password: 'demo-nirmaan-2026', name: 'Imran Shaikh', sites: ['sitepune'] },
}
export const COMPANY = 'Patil Constructions'

const phone = (n) => `90000${String(n).padStart(5, '0')}`
const none = { mason: 0, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 }

export async function records(day) {
  await build({ entryPoints: ['src/domain/sample.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/demo-sample.mjs', logLevel: 'error' })
  const { sampleFor } = await import(`../node_modules/.cache/demo-sample.mjs?${Date.now()}`)
  const book = sampleFor(day)
  const far = (id, name, project, today, spot, need, finish) => ({
    id, name, marathi: '', project, today, railMin: 0, stop: 'Virar', spot, need: { ...none, ...need }, attendance: null, kind: 'office',
    workDone: 34, planned: 38, finish, stages: [], budget: 8500000, spent: 2600000, received: 3000000,
    stock: { cement: { have: 180, perDay: 30, days: 4 }, steel: { have: 900, perDay: 150, days: 5 } },
  })
  book.sites.push(
    far('sitepune', 'Pune', 'IT park block B', 'Column shuttering', [18.5912, 73.7389], { mason: 3, carpenter: 2, helper: 4 }, '2027-08-30'),
    far('sitenagpur', 'Nagpur', 'Warehouse', 'Floor concrete', [21.1458, 79.0882], { mason: 2, helper: 3 }, '2027-05-15'),
    far('sitebengaluru', 'Bengaluru', 'School wing', 'Brickwork', [12.9716, 77.5946], { mason: 2, electrician: 1, helper: 2 }, '2027-07-01'),
  )
  const crew = [['Vikram Jadhav', 'mason', 'sitepune'], ['Santosh More', 'mason', 'sitepune'], ['Pravin Kale', 'carpenter', 'sitepune'], ['Rafiq Ansari', 'helper', 'sitepune'], ['Mahesh Gite', 'helper', 'sitepune'],
    ['Deepak Meshram', 'mason', 'sitenagpur'], ['Nilesh Uike', 'helper', 'sitenagpur'], ['Kiran Gowda', 'mason', 'sitebengaluru'], ['Manjunath R', 'electrician', 'sitebengaluru'], ['Lakshmi Devi', 'helper', 'sitebengaluru']]
  book.workers.push(...crew.map(([name, trade, place], i) => ({ id: 900 + i, name, trade, place, present: true, daysThisWeek: 5 })))
  book.workers = book.workers.map((w, i) => (i % 5 === 4 ? w : { ...w, phone: phone(w.id) }))

  book.materials = [{ id: 'm1', name: 'Sand', unit: 'loads' }, { id: 'm2', name: 'Tiles', unit: 'boxes' }, { id: 'm3', name: 'Paint', unit: 'litres' }]
  const stock = (site, item, have, perDay, days) => { book.sites.find((s) => s.id === site).stock[item] = { have, perDay, days } }
  stock('virar', 'm1', 6, 2, 3); stock('saphale', 'm1', 1, 2, 3); stock('palghar', 'm2', 140, 20, 4); stock('dahanu', 'm3', 60, 8, 5)

  const supplier = (n, name, items) => ({ id: `c${n}`, kind: 'supplier', name, phone: phone(70000 + n), items })
  const trade = (n, name, work) => ({ id: `c${n}`, kind: 'trade', name, phone: phone(80000 + n), work })
  book.contacts = [
    supplier(1, 'Shree Cement Agency', ['cement']), supplier(2, 'Konkan Steel Traders', ['steel']), supplier(3, 'Jai Ambe Block Works', ['blocks']),
    supplier(4, 'Vaitarna Sand Suppliers', ['m1']), supplier(5, 'Royal Tiles and Sanitary', ['m2']), supplier(6, 'Asian Colour House', ['m3']), supplier(7, 'Pune Build Mart', ['cement', 'steel', 'm1']),
    trade(11, 'Suresh Electricals', 'Electrician'), trade(12, 'Akash Wiring Works', 'Electrician'), trade(13, 'Ravi Plumbing', 'Plumber'), trade(14, 'Om Sai Transport', 'Transport'),
    trade(15, 'Balaji Labour Supply', 'Labour contractor'), trade(16, 'Dinesh Carpentry', 'Carpenter'), trade(17, 'Nagpur Wire Works', 'Electrician'),
  ]
  const back = (n) => new Date(Date.parse(day) - n * 864e5).toISOString().slice(0, 10)
  const paid = (n, what, amount, site, by = 'Ganesh Patil') => ({ date: back(n), what, amount, ...(site ? { site, by } : {}) })
  book.ledger = [paid(14, 'School first instalment · received', 650000, 'Saphale'), paid(12, 'Material', -48500, 'Virar'), paid(9, 'Transport', -1800, 'Palghar'),
    paid(7, 'Weekly wages', -512400), paid(6, 'Cement bill · paid', -96000, 'Saphale'), paid(5, 'Tools', -3200, 'Saphale', 'Sunita Raut'),
    paid(4, 'Equipment hire', -12000, 'Virar'), paid(3, 'Tea and food', -850, 'Saphale', 'Sunita Raut'), paid(2, 'Material', -22000, 'Pune'), paid(1, 'Transport', -400, 'Saphale', 'Sunita Raut')]
  return book
}
