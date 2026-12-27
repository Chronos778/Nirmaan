// `npm run test:e2e`: contractor and supervisors against the real database rules, attacked and compared after random changes.
import { strict as assert } from 'node:assert'
import { build } from 'esbuild'
import { writeFileSync, mkdirSync } from 'node:fs'
import { ACCOUNTS, COMPANY as COMPANY_NAME, records as demoRecords } from './demo-data.mjs'
import { startDemo } from './demo-server.mjs'

mkdirSync('node_modules/.cache', { recursive: true })
writeFileSync('node_modules/.cache/e2e-app.ts', `
export * as ops from '../../src/domain/ops'
export { settle } from '../../src/domain/settle'
export { load, TRADES, TRADE_NAME } from '../../src/domain/data'
`)
await build({ entryPoints: ['node_modules/.cache/e2e-app.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/e2e-app.mjs', logLevel: 'error' })
// Each phone is its own copy of the app, because the records are held in the module.
const phone = (name) => import(`../node_modules/.cache/e2e-app.mjs?${name}`)

const demo = await startDemo({ port: 54999, quiet: true })
const B = demo.base
let checks = 0
const ok = (what) => console.log(`  ok  ${what}`)
const same = (a, b, what) => { checks++; assert.deepEqual(a, b, what) }
const yes = (v, what) => { checks++; assert.ok(v, what) }

async function http(path, { token, body, method = 'POST' } = {}) {
  const r = await fetch(B + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) })
  const text = await r.text()
  return { status: r.status, data: text ? JSON.parse(text) : null }
}
async function signIn(email, password) {
  const r = await http('/auth/v1/token?grant_type=password', { body: { email, password } })
  assert.equal(r.status, 200, `sign in ${email}`)
  const token = r.data.access_token
  return {
    token, id: r.data.user.id,
    rpc: (name, body) => http(`/rest/v1/rpc/${name}`, { token, body }),
    get: (path) => http(`/rest/v1/${path}`, { token, method: 'GET' }),
  }
}
const login = async () => ({
  boss: await signIn(ACCOUNTS.contractor.email, ACCOUNTS.contractor.password),
  saphale: await signIn(ACCOUNTS.supervisor.email, ACCOUNTS.supervisor.password),
  pune: await signIn(ACCOUNTS.supervisor2.email, ACCOUNTS.supervisor2.password),
})
let n = 0
const entry = (part) => ({ id: `e2e-${++n}`, by: 'Forged Name', at: Date.now(), label: 'Test', moves: [], transfers: [], ...part })
const book = async (who) => { const r = await who.rpc('get_book'); assert.equal(r.status, 200, JSON.stringify(r.data)); return r.data }
const save = async (who, day, add, remove = []) => who.rpc('save_changes', { p_day: day, p_add: add, p_remove: remove })

/** Loads a book into a phone and returns its settled list. */
function open(app, got) { app.load({ ...got.records, today: got.day, name: '' }); return app.settle(got.list) }

/** What a supervisor's screens show for one of their sites. It must match the contractor's, apart from money. */
function view(app, state, id) {
  const { ops } = app
  const names = (t) => ops.cell(state, id, t).crew.map((p) => p.worker.name).sort()
  return {
    head: ops.headcount(state, id),
    crew: Object.fromEntries(app.TRADES.map((t) => [t, { need: ops.cell(state, id, t).need, names: names(t) }])),
    absent: ops.everyone(state).filter((w) => ops.whereIs(state, w) === id && !ops.isIn(state, w)).map((w) => w.name).sort(),
    stock: Object.fromEntries(ops.items(state).map((i) => [i, ops.stockAt(state, id, i)]).filter(([, k]) => k)),
    reported: ops.hasReported(state, id), stopped: ops.stopped(state, id)?.why ?? null, work: ops.workToday(state, id), done: ops.site(state, id).workDone,
    progress: ops.project(state, id).done, name: ops.site(state, id).name, spot: ops.spotOf(state, id) ?? null,
  }
}

const bossApp = await phone('boss'), supApp = { saphale: await phone('saphale'), pune: await phone('pune') }
const SITES = { saphale: 'saphale', pune: 'sitepune' }

// ---- Signing in and who sees what
let who = await login()
assert.equal((await http('/auth/v1/token?grant_type=password', { body: { email: ACCOUNTS.contractor.email, password: 'wrong-password' } })).status, 400); checks++
for (const [path, token] of [['get_book', null], ['get_book', 'garbage']]) yes((await http(`/rest/v1/rpc/${path}`, { token })).status !== 200, 'no book without signing in')
ok('a wrong password and a missing sign-in get nothing')

const day = (await who.boss.rpc('today')).data
const truth = await demoRecords(day)
for (const key of ['saphale', 'pune']) {
  const got = await book(who[key]), text = JSON.stringify(got), mine = SITES[key]
  same(got.records.cash, { bank: 0, coming: [] }, 'no money')
  same(got.records.ledger, undefined, 'no payment history')
  yes(got.records.sites.every((s) => s.budget === 1 && s.spent === 0 && s.received === 0), 'no budgets')
  yes(got.records.sites.filter((s) => s.id !== mine).every((s) => s.hidden && !s.project && !s.today && !s.spot && Object.keys(s.stock).length === 0), 'other sites are only names')
  yes(got.records.workers.every((w) => w.place === mine), 'only their own people')
  for (const w of truth.workers) if (w.place !== mine) { yes(!got.records.workers.some((x) => x.id === w.id), 'no other worker'); if (w.phone) yes(!text.includes(w.phone), `no phone of ${w.name}`) }
  for (const c of truth.contacts) yes(text.includes(c.phone) === (c.kind === 'supplier'), `${c.kind} ${c.name}`)
  yes(!text.includes('8500000') && !text.includes('785000'), 'no sums')
}
ok('each supervisor receives only their site, its people, suppliers and no money')

for (const t of ['books', 'changes', 'closed_days', 'companies']) for (const w of [who.boss, who.saphale]) yes((await w.get(`${t}?select=*`)).status !== 200, `${t} can't be read directly`)
same((await who.saphale.get('invites?select=*')).data, [], 'supervisors see no invites')
for (const [name, body] of [['replace_records', { p_records: truth }], ['create_invite', { p_name: 'X Y', p_role: 'manager', p_sites: [] }], ['set_member', { p_user: who.saphale.id, p_role: 'manager', p_sites: [] }], ['remove_member', { p_user: who.boss.id }], ['server_book', { p_user: who.boss.id }], ['server_take_invite', { p_code: 'AAAAAAAAAA', p_user: who.saphale.id, p_name: 'x' }]]) {
  const r = await who.saphale.rpc(name, body)
  yes(r.status !== 200, `supervisor cannot call ${name}: ${r.status}`)
}
yes((await who.saphale.rpc('create_company', { p_company: 'Mine', p_name: 'Me', p_records: truth })).status !== 200, 'no second company')
ok('supervisors cannot read tables, manage people or call server-only functions')

// ---- Photos follow the same line
for (const [i, subject] of ['site:virar', 'site:saphale', `worker:${truth.workers.find((w) => w.place === 'virar').id}:x`].entries()) {
  const company = (await book(who.boss)).company.id, path = `${company}/photo${i}.jpg`
  yes((await http(`/storage/v1/object/photos/${path}`, { token: who.boss.token, body: {} })).status === 200, 'office uploads')
  yes((await http('/rest/v1/photos', { token: who.boss.token, body: { id: crypto.randomUUID(), company_id: company, subject, path } })).status === 200, 'office records it')
}
same((await who.saphale.get('photos?select=subject')).data.map((p) => p.subject), ['site:saphale'], 'a supervisor sees only their photos')
const all = (await who.boss.get('photos?select=path')).data.map((p) => p.path)
same((await http('/storage/v1/object/sign/photos', { token: who.saphale.token, body: { paths: all } })).data.filter((x) => x.signedURL).length, 1, 'and gets links only for those')
ok('photos of other sites and their workers stay private')

// ---- What a supervisor may and may not change
const at = (id) => truth.workers.find((w) => w.place === id).id
const good = [
  { marks: [{ workerId: at('saphale'), present: false, status: 'absent' }], reported: 'saphale' },
  { need: { site: 'saphale', trade: 'mason', more: 2 } }, { used: { site: 'saphale', item: 'cement', qty: 10 } },
  { bought: { site: 'saphale', item: 'm1', qty: 4 } }, { delivery: { site: 'saphale', item: 'cement', days: 1 } },
  { expense: { site: 'saphale', kind: 'Food', amount: 250 } }, { stop: { site: 'saphale', why: 'Rain', days: 1 } },
  { progress: { site: 'saphale', done: 66 } }, { work: { site: 'saphale', text: 'Roof sheets' } }, { event: { site: 'saphale', date: day, title: 'Visit' } },
  { material: { id: 'm77', name: 'Putty', unit: 'bags' }, contact: { id: 'c77', kind: 'supplier', name: 'Putty House', phone: '9820000077', items: ['m77'] } },
  // A supplier already saved can be given one more thing to supply.
  { contact: { ...truth.contacts.find((c) => c.id === 'c1'), items: ['cement', 'm77'] } },
].map(entry)
let r = await save(who.saphale, day, good)
same([r.status, r.data.refused], [200, []], 'own site changes are taken')
same(r.data.list.map((a) => a.by), good.map(() => ACCOUNTS.supervisor.name), 'under their own name, not the forged one')
const bad = [
  { marks: [{ workerId: at('virar'), present: false }] }, { reported: 'virar' }, { need: { site: 'virar', trade: 'mason', more: 2 } }, { expense: { site: 'virar', kind: 'Food', amount: 9 } },
  { moves: [{ workerId: at('saphale'), from: 'saphale', to: 'virar', as: 'mason', arrives: 1, cost: 1 }] }, { transfers: [{ item: 'cement', from: 'virar', to: 'saphale', qty: 1, cost: 1 }] },
  { bank: { amount: 1 } }, { rates: { mason: 1 } }, { bill: { id: 'x', what: 'x', amount: -5, inDays: 1 } }, { hired: [] }, { editSite: { id: 'saphale', budget: 2 } }, { closed: { site: 'saphale' } },
  { editWorker: { id: at('saphale'), name: 'Z' } }, { removed: { workerId: at('saphale') } }, { material: { id: 'm1', name: 'x', unit: 'x' } }, { material: { id: 'm2', name: 'Tiles', unit: 'boxes', removed: true } }, { material: { id: 'm77', name: 'Other', unit: 'x' } },
  { contact: { ...truth.contacts.find((c) => c.id === 'c2'), phone: '9999999999' } }, { contact: { ...truth.contacts.find((c) => c.id === 'c2'), removed: true } }, { contact: { ...truth.contacts.find((c) => c.id === 'c7'), items: ['cement'] } },
  { contact: { ...truth.contacts.find((c) => c.id === 'c11'), kind: 'supplier', items: ['cement'] } }, { contact: { id: 'c9', name: 'x', phone: '1', kind: 'trade' } }, { opened: {} }, { somethingNew: 1 },
].map(entry)
r = await save(who.saphale, day, bad)
same([r.status, r.data.refused.length, r.data.list.length], [200, bad.length, good.length], `all ${bad.length} refused`)
r = await save(who.saphale, day, [null, 5, 'x', {}, { id: 7 }, { id: 'x'.repeat(61) }, { id: 'nolabel', moves: [], transfers: [] }].filter((x) => x !== null))
yes(r.status === 200 && r.data.list.length === good.length, 'junk is ignored')
yes((await save(who.saphale, '2020-01-01', [entry({})])).status !== 200, 'a closed day takes nothing')
yes((await save(who.saphale, day, Array.from({ length: 501 }, () => entry({})))).status !== 200, 'no floods')
ok(`supervisor: ${good.length} allowed changes taken, ${bad.length} forbidden ones refused`)

const bossEntry = entry({ work: { site: 'virar', text: 'Secret pour' } })
await save(who.boss, day, [bossEntry])
await save(who.saphale, day, [], [bossEntry.id])
yes((await book(who.boss)).list.some((a) => a.id === bossEntry.id), "a supervisor cannot take back the office's change")
yes(!JSON.stringify(await book(who.saphale)).includes('Secret pour'), 'or see work at other sites')
await save(who.saphale, day, [], [good[0].id])
yes(!(await book(who.boss)).list.some((a) => a.id === good[0].id), 'but takes back their own')
await save(who.saphale, day, [good[0]])
yes(!(await book(who.boss)).list.some((a) => a.id === good[0].id), 'and a resend does not bring it back')
ok('undo and resend behave')

// ---- Random days: after every change from any phone, each supervisor's screens must match the contractor's
let seed = 1
const rand = (k) => { seed = (seed * 48271) % 2147483647; return seed % k }
const pick = (a) => a[rand(a.length)]

async function randomDay(run, steps) {
  seed = run * 7919 + 13
  await demo.reset(); who = await login()
  let applied = 0
  for (let i = 0; i < steps; i++) {
    const actor = rand(10) < 7 ? 'boss' : pick(['saphale', 'pune'])
    const got = await book(who[actor])
    const app = actor === 'boss' ? bossApp : supApp[actor]
    const s = open(app, got), { ops, TRADES } = app
    const sites = ops.sites(s).filter((x) => actor === 'boss' || x.id === SITES[actor])
    if (!sites.length) continue
    const site = pick(sites).id, people = ops.everyone(s).filter((w) => actor === 'boss' || ops.whereIs(s, w) === site)
    const w = people.length ? pick(people) : null, item = pick(ops.items(s)), trade = pick(TRADES), stock = ops.stockAt(s, site, item)
    const anyone = [
      () => w && ops.whereIs(s, w) !== 'camp' && ops.withMarkDetail(s, w.id, pick(['full', 'half', 'absent']), rand(3)),
      () => ops.withAttendance(s, site, {}),
      () => ops.withNeed(s, site, trade, rand(5) - 2), () => stock && ops.withUse(s, site, item, rand(20)),
      () => ops.withBought(s, site, item, 1 + rand(50), rand(2) * 500, stock ? undefined : { perDay: 1 + rand(9), days: rand(6) }),
      () => stock && ops.withDelay(s, site, item, 1 + rand(3)), () => ops.withStop(s, site, pick(['Rain', 'No power']), rand(3)),
      () => ops.withProgress(s, site, rand(101)), () => ops.withWork(s, site, `Task ${i}`), () => ops.withExpense(s, site, 'Food', 1 + rand(900)),
    ]
    const office = [
      () => { const free = ops.everyone(s).filter((x) => ops.canMove(s, x) && ops.whereIs(s, x) !== site); return free.length && ops.withMoves(s, site, trade, [pick(free).id]) },
      () => { const free = ops.everyone(s).filter((x) => ops.canMove(s, x) && ops.whereIs(s, x) !== site); return free.length && ops.withMoves(s, pick(['saphale', 'sitepune']), trade, [pick(free).id, pick(free).id].filter((v, k, a) => a.indexOf(v) === k)) },
      () => { const other = pick(sites).id, have = ops.stockAt(s, other, item)?.have ?? 0; return other !== site && have > 0 && ops.withStock(s, other, site, item, 1 + rand(have)) },
      () => ops.withHire(s, `Hand ${run}-${i}`, trade, pick([site, 'camp']), '9111100000'),
      () => w && ops.withWorkerEdit(s, w.id, { name: `Renamed ${i}`, phone: '9222200000' }),
      () => w && rand(3) === 0 && ops.withWorkerRemoved(s, w.id),
      () => ops.withSiteEdit(s, site, { need: Object.fromEntries(TRADES.map((t) => [t, rand(4)])) }),
      () => ops.withSpot(s, site, [18 + rand(1000) / 100, 73 + rand(500) / 100]),
      () => ops.withMaterial(s, { name: `Extra ${run}-${i}`, unit: 'bags' }),
      () => ops.withContact(s, { kind: pick(['supplier', 'trade']), name: `Contact ${i}`, phone: '9333300000', items: [item] }),
    ]
    let next
    try { next = pick(actor === 'boss' ? [...anyone, ...office, ...office] : anyone)() } catch (e) { throw new Error(`run ${run} step ${i} ${actor}: ${e.message}`) }
    if (!next) continue
    const action = entry(next.at(-1))
    const sent = await save(who[actor], got.day, [action])
    same([sent.status, sent.data.refused], [200, []], `run ${run} step ${i} ${actor} ${action.label}: ${JSON.stringify(sent.data)}`)
    applied++

    const owner = await book(who.boss), os = open(bossApp, owner)
    yes(!os.find((a) => a.id === action.id)?.lost, `run ${run} step ${i}: lost on the contractor's phone: ${action.label}`)
    for (const key of ['saphale', 'pune']) {
      const mine = await book(who[key]), app2 = supApp[key]
      let theirs
      try { theirs = open(app2, mine) } catch (e) { throw new Error(`run ${run} step ${i} ${key} could not open after "${action.label}": ${e.stack}`) }
      const lost = theirs.filter((a) => a.lost && !os.find((x) => x.id === a.id)?.lost)
      same(lost.map((a) => `${a.label}: ${a.lost}`), [], `run ${run} step ${i} ${key} after "${action.label}"`)
      same(view(app2, theirs, SITES[key]), view(bossApp, os, SITES[key]), `run ${run} step ${i} ${key} differs after ${actor} "${action.label}" ${JSON.stringify(action)}`)
    }
  }
  return applied
}

let total = 0
for (let run = 1; run <= Number(process.env.RUNS ?? 8); run++) total += await randomDay(run, 60)
ok(`${total} random changes: both supervisors matched the contractor after every one`)

// ---- The day closes, and the next morning agrees too
const before = await book(who.boss), bs = open(bossApp, before)
const morning = Object.fromEntries(['saphale', 'sitepune'].map((id) => [id, { names: bossApp.ops.everyone(bs).filter((w) => bossApp.ops.whereIs(bs, w) === id).map((w) => w.name).sort() }]))
const materials = bossApp.ops.materials(bs).map((m) => m.name).sort(), contacts = bossApp.ops.contacts(bs).length
await demo.db.db.query(`update public.books set day = day - 2`)
await demo.db.db.query(`update public.changes set day = day - 2`)
yes((await http('/functions/v1/open-day')).status === 401, 'opening the day needs a sign-in')
r = await http('/functions/v1/open-day', { token: who.saphale.token })
same(r.status, 200, JSON.stringify(r.data))
const after = await book(who.boss), as = open(bossApp, after)
same(after.list, [], 'a fresh list')
{
  const stored = (await demo.db.db.query('select day, records from public.closed_days order by day limit 1')).rows[0]
  const roll = (await who.boss.rpc('get_attendance', { p_day: stored.day })).data
  yes(roll.length === bossApp.ops.everyone(bs).length, `every worker is filed for the closed day (${roll.length})`)
  yes(!('roll' in after.records), 'and the roll is not carried in the records')
  const mine = (await who.saphale.rpc('get_attendance', { p_day: stored.day })).data
  yes(mine.length && mine.every((x) => x.site === 'saphale'), 'a supervisor sees only their site')
}
same(bossApp.ops.materials(as).map((m) => m.name).sort(), materials, 'materials carried over')
same(bossApp.ops.contacts(as).length, contacts, 'contacts carried over')
for (const [key, id] of Object.entries(SITES)) {
  if (!bossApp.ops.sites(as).some((s) => s.id === id)) continue
  same(bossApp.ops.everyone(as).filter((w) => bossApp.ops.whereIs(as, w) === id).map((w) => w.name).sort(), morning[id].names, `${id} crew carried over`)
  const mine = await book(who[key])
  same(view(supApp[key], open(supApp[key], mine), id), view(bossApp, open(bossApp, after), id), `${key} next morning`)
}
ok('closing the day keeps people, materials and contacts, for every role')

// ---- Joining and leaving
await demo.reset(); who = await login()
const code = (await who.boss.rpc('create_invite', { p_name: 'New Person', p_role: 'supervisor', p_sites: ['virar'] })).data
const join = (body) => http('/functions/v1/join', { body })
same((await join({ code: 'AAAAAAAAAA' })).data.error, 'bad_code', 'wrong code')
same((await join({ code })).data.sites, ['Virar'], 'the code says which site')
same((await join({ code, email: 'n@example.test', password: 'short', name: 'New' })).data.error, 'weak_password', 'weak password')
same((await join({ code, email: ACCOUNTS.contractor.email, password: 'long-enough-1', name: 'New' })).data.error, 'email_exists', 'taken email')
same((await join({ code, email: 'n@example.test', password: 'long-enough-1', name: 'New Person' })).status, 200, 'joins')
same((await join({ code })).data.error, 'bad_code', 'a code works once')
const fresh = await signIn('n@example.test', 'long-enough-1')
same((await book(fresh)).me.sites, ['virar'], 'sees Virar')
await who.boss.rpc('set_member', { p_user: fresh.id, p_role: 'supervisor', p_sites: ['boisar'] })
yes((await book(fresh)).records.sites.filter((s) => !s.hidden).map((s) => s.id).join() === 'boisar', 'moved to Boisar')
await who.boss.rpc('remove_member', { p_user: fresh.id })
same((await fresh.rpc('get_book')).data, null, 'removed: no book')
yes((await save(fresh, day, [entry({})])).status !== 200, 'removed: cannot write')
ok('invite, join, change of site and removal')

// ---- An ordinary new company starts empty and sees nothing of the demo
const sign = await http('/auth/v1/signup', { body: { email: 'real@example.test', password: 'a-real-password-1', data: { name: 'Real Builder' } } })
const real = await signIn('real@example.test', 'a-real-password-1')
same([sign.status, (await real.rpc('get_book')).data], [200, null], 'no company yet')
same((await real.rpc('create_company', { p_company: 'Real Builders', p_name: 'Real Builder', p_records: { sites: [], workers: [], cash: { bank: 0, coming: [] } } })).status, 200, 'creates one')
const own = await book(real)
same([own.records.sites, own.records.workers, own.list], [[], [], []], 'it is empty')
yes(!JSON.stringify(own).includes('Patil'), 'nothing of the demo company')
same((await real.get('members?select=name')).data.map((m) => m.name), ['Real Builder'], 'only themselves')
ok('a new contractor starts empty and is walled off')

// ---- Attendance for every day, advances, and leaving
{
  const boss = real
  const worker = (id, place) => ({ id, name: `W${id}`, trade: 'mason', place, present: true, daysThisWeek: 1 })
  const today = (await book(boss)).day
  const site = { id: 'sa', name: 'A', marathi: '', finish: '2027-12-31', minFromVirar: 0, workDone: 0, ready: '', project: 'P', budget: 1, spentBefore: 0, need: { mason: 1, bar: 0, carpenter: 0, electrician: 0, plumber: 0, helper: 0 } }
  same((await boss.rpc('replace_records', { p_records: { sites: [site], workers: [worker(1, 'sa')], cash: { bank: 0, coming: [] } } })).status, 200, 'records in')
  const past = '2026-01-05'
  same((await boss.rpc('mark_attendance', { p_day: past, p_worker: '1', p_status: 'half' })).status, 200, 'office fills a past day')
  const rows = (await boss.rpc('get_attendance', { p_day: past })).data
  same([rows.length, rows[0].status, rows[0].fixedBy], [1, 'half', 'Real Builder'], 'it is kept, with who did it')
  yes((await boss.rpc('mark_attendance', { p_day: today, p_worker: '1', p_status: 'full' })).status !== 200, 'today is not a past day')
  // Someone added today, who is not in the records until the day closes.
  same((await save(boss, today, [entry({ hired: [{ id: 77, name: 'New Man', trade: 'mason', place: 'sa', present: true, daysThisWeek: 1 }] })])).data.refused, [], 'hired today')
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10)
  const marked = await boss.rpc('mark_attendance', { p_day: yesterday, p_worker: '77', p_status: 'full' })
  same(marked.status, 200, JSON.stringify(marked.data))
  same((await boss.rpc('get_attendance', { p_day: yesterday })).data.map((r) => r.name), ['New Man'], 'filed')
  const unpaid = new Date(today + 'T00:00:00Z').getUTCDay() !== 0
  same((await book(boss)).list.flatMap((a) => a.hired ?? [])[0].daysThisWeek, unpaid ? 2 : 1, 'and counted towards this week')
  yes((await boss.rpc('mark_attendance', { p_day: past, p_worker: '999', p_status: 'full' })).status !== 200, 'nobody unknown')
  same((await boss.rpc('get_attendance_month', { p_month: '2026-01-20' })).data.map((r) => r.day), [past], 'the month download')
  yes((await real.rpc('get_attendance', { p_day: past })).data.length === 1 && (await who.boss.rpc('get_attendance', { p_day: past })).data.length === 0, 'another company sees none of it')
  yes((await who.saphale.rpc('mark_attendance', { p_day: past, p_worker: '1', p_status: 'full' })).status !== 200, 'a supervisor cannot change history')
  yes((await who.saphale.rpc('delete_company', { p_name: COMPANY_NAME })).status !== 200, 'a supervisor cannot delete the company')
  yes((await save(who.saphale, (await book(who.saphale)).day, [entry({ advance: { workerId: 1, amount: 100 } })])).data.refused.length === 1, 'a supervisor cannot give an advance')
  yes((await save(who.saphale, (await book(who.saphale)).day, [entry({ costs: { travelShort: 1, travelLong: 1, tempoTrip: 1 } })])).data.refused.length === 1, 'or set costs')
  ok('attendance history, and who may change it')

  for (let i = 0; i < 25; i++) await boss.rpc('log_error', { p_message: `boom ${i}`, p_place: '/' })
  yes((await boss.get('client_errors?select=message')).status !== 200 || !(await boss.get('client_errors?select=message')).data.length, 'nobody can read the error log from the app')
  yes((await boss.rpc('delete_company', { p_name: 'wrong' })).status !== 200, 'the name must match')
  yes((await boss.rpc('delete_me')).status !== 200, 'an owner deletes the company, not just the login')
  const gone = await boss.rpc('delete_company', { p_name: 'Real Builders' }); same(gone.status, 200, 'deleted')
  same((await demo.db.db.query("select count(*)::int as n from auth.users where email = 'real@example.test'")).rows[0].n, 0, 'the login is gone')
  yes((await book(who.boss)).records.sites.length > 1, 'the other company is untouched')
  ok('deleting a company removes it and nothing else')
}

await demo.close()
console.log(`\n${checks} checks passed`)
process.exit(0)
