/*
 * Signs up made-up people on the LOCAL Supabase and tries everything they should and shouldn't be able to do.
 * Start it with `npx supabase start`, then `npm run test:access`.
 */
import { createClient } from '@supabase/supabase-js'
import { build } from 'esbuild'
import { execSync } from 'node:child_process'
import { strict as assert } from 'node:assert'

const env = JSON.parse(execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString())
const URL = env.API_URL
assert.match(URL, /127\.0\.0\.1|localhost/, 'This check only runs against a local Supabase')
const PUBLIC = env.PUBLISHABLE_KEY ?? env.ANON_KEY, SECRET = env.SERVICE_ROLE_KEY ?? env.SECRET_KEY
await build({ entryPoints: ['src/domain/sample.ts'], bundle: true, format: 'esm', outfile: 'node_modules/.cache/sample.mjs' })
const { sampleFor } = await import('../../node_modules/.cache/sample.mjs')

const admin = createClient(URL, SECRET, { auth: { persistSession: false } })
const run = Math.random().toString(36).slice(2, 8), password = `pw-${run}-${run}`
const fresh = () => createClient(URL, PUBLIC, { auth: { persistSession: false, storageKey: Math.random().toString() } })
let n = 0
const ok = (what) => { n++; process.stdout.write(`  ok  ${what}\n`) }
const call = async (c, name, args) => { const { data, error } = await c.rpc(name, args); if (error) throw new Error(error.message); return data }
const refuses = async (work, why, what) => { await assert.rejects(work, (e) => (assert.match(String(e.message), why), true), what); ok(what) }
const entry = (part, id = `${run}-${++entry.n}`) => ({ id, by: 'Somebody else', at: Date.now(), label: 'Test', moves: [], transfers: [], ...part })
entry.n = 0

async function contractor(name) {
  const email = `${name}-${run}@example.test`
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } })
  assert.equal(error, null)
  const c = fresh()
  assert.equal((await c.auth.signInWithPassword({ email, password })).error, null)
  return c
}
const join = async (body) => { const r = await fetch(`${URL}/functions/v1/join`, { method: 'POST', headers: { apikey: PUBLIC, 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) } }

// Someone who only types an email can't get in without confirming it
{
  const c = fresh(), email = `new-${run}@example.test`
  const up = await c.auth.signUp({ email, password })
  assert.equal(up.error, null); assert.equal(up.data.session, null)
  assert.equal((await c.auth.signInWithPassword({ email, password })).error?.code, 'email_not_confirmed')
  ok('a new contractor must confirm their email before signing in')
}

const owner = await contractor('Owner'), rival = await contractor('Rival')
const day = await call(owner, 'today'), records = { ...sampleFor(day), rates: { mason: 66123 } }
assert.equal(await call(owner, 'get_book'), null); ok('signed in without a company gives no book')
await call(owner, 'create_company', { p_company: 'Patil Constructions', p_name: 'Owner', p_records: records })
await call(rival, 'create_company', { p_company: 'Rival Builders', p_name: 'Rival', p_records: { sites: [], workers: [], cash: { bank: 1, coming: [] } } })
await refuses(() => call(owner, 'create_company', { p_company: 'Second', p_name: 'Owner', p_records: records }), /already_in/, 'one person, one company')
await refuses(() => call(rival, 'replace_records', { p_records: { sites: 'x' } }), /bad_records/, 'broken records are refused')

const code = await call(owner, 'create_invite', { p_name: 'Sunita Raut', p_role: 'supervisor', p_sites: ['saphale'] })
assert.match(code, /^[A-HJ-NP-Z2-9]{10}$/)
assert.equal((await join({ code: 'AAAAAAAAAA' })).error, 'bad_code')
const peek = await join({ code: `${code.slice(0, 5)}-${code.slice(5).toLowerCase()}` })
assert.deepEqual([peek.company, peek.role, peek.sites], ['Patil Constructions', 'supervisor', ['Saphale']]); ok('a code shows who it is from')
assert.equal((await join({ code, email: `sup-${run}@example.test`, password: 'short', name: 'Sunita' })).error, 'weak_password')
const both = await Promise.all([1, 2].map((i) => join({ code, email: `sup${i}-${run}@example.test`, password, name: 'Sunita Raut' })))
assert.deepEqual(both.map((b) => b.status).sort(), [200, 400]); ok('two people racing for one code: one gets in')
const loser = both.findIndex((b) => b.status !== 200) + 1, winner = 3 - loser
assert.notEqual((await fresh().auth.signInWithPassword({ email: `sup${loser}-${run}@example.test`, password })).error, null); ok('the other is left without an account')
assert.equal((await join({ code })).error, 'bad_code'); ok('a used code is dead')
const sup = fresh()
assert.equal((await sup.auth.signInWithPassword({ email: `sup${winner}-${run}@example.test`, password })).error, null)

// What a supervisor is told
const mine = await call(sup, 'get_book'), theirs = await call(owner, 'get_book')
assert.equal(theirs.records.cash.bank, 785000)
assert.deepEqual(mine.records.cash, { bank: 0, coming: [] })
assert.ok(mine.records.sites.every((s) => s.budget === 1 && s.spent === 0 && s.received === 0 && (s.history ?? []).every((h) => h.spent === 0)))
assert.ok(!JSON.stringify(mine).includes(String(records.sites[0].budget))); assert.ok(!JSON.stringify(mine).includes('66123')); assert.equal(theirs.records.rates.mason, 66123); ok('a supervisor never receives the bank, bills, budgets, spending or day rates')
assert.deepEqual(mine.records.sites.map((s) => s.id), theirs.records.sites.map((s) => s.id))

// What a supervisor may change
const at = (site) => records.workers.find((w) => w.place === site).id
const save = async (c, add, remove = []) => call(c, 'save_changes', { p_day: day, p_add: add, p_remove: remove })
let got = await save(sup, [entry({ label: 'Attendance', reported: 'saphale', marks: [{ workerId: at('saphale'), present: false, status: 'absent' }] })])
assert.equal(got.refused.length, 0); assert.equal(got.list.at(-1).by, 'Sunita Raut'); assert.equal(got.list.at(-1).own, true); ok('marks their own site, under their own name')
const tries = {
  "marks another site's worker": { marks: [{ workerId: at('virar'), present: false }] },
  'reports another site': { reported: 'virar' },
  'moves a worker': { moves: [{ workerId: at('virar'), from: 'virar', to: 'saphale', as: 'mason', arrives: 1, cost: 1 }] },
  'sends stock': { transfers: [{ item: 'cement', from: 'virar', to: 'saphale', qty: 1, cost: 1 }] },
  'adds a bill': { bill: { id: 'b', what: 'x', amount: 1, inDays: 1 } }, 'changes the bank': { bank: { amount: 1 } },
  'changes the day rates': { rates: { mason: 1 } }, 'pays a bill': { billPaid: { id: 'school', amount: 1 } }, 'hires': { hired: [] }, 'opens a site': { opened: {} }, 'lets someone go': { left: { workerId: 1 } },
  'spends at another site': { expense: { site: 'virar', kind: 'Tools', amount: 5 } }, 'adds a date for everyone': { event: { date: day, title: 'x' } },
  'invents a field': { surprise: 1 }, 'hides a null site': { need: null },
}
got = await save(sup, Object.values(tries).map((t) => entry(t)))
assert.equal(got.refused.length, Object.keys(tries).length, `let through: ${Object.keys(tries).length - got.refused.length}`); ok(`a supervisor is stopped ${got.refused.length} ways: ${Object.keys(tries).join(', ')}`)

// A worker sent to the site becomes theirs to mark, one sent away stops being
const here = at('virar'), away = records.workers.filter((w) => w.place === 'saphale')[2].id
await save(owner, [entry({ label: 'Move', moves: [{ workerId: here, from: 'virar', to: 'saphale', as: 'mason', arrives: 1, cost: 1 }, { workerId: away, from: 'saphale', to: 'virar', as: 'mason', arrives: 1, cost: 1 }] })])
got = await save(sup, [entry({ marks: [{ workerId: here, present: true }] }), entry({ marks: [{ workerId: away, present: true }] })])
assert.equal(got.refused.length, 1); ok('who a supervisor may mark follows the moves')

// Money in the list
const bill = entry({ label: 'Crane bill', bill: { id: 'crane', what: 'Crane', amount: -99111, inDays: 3 } }), far = entry({ label: 'Tools for Virar', expense: { site: 'virar', kind: 'Tools', amount: 77222 } })
const paid = entry({ label: 'Day rates changed', rates: { mason: 55321 } })
const near = entry({ label: 'Tools for Saphale', expense: { site: 'saphale', kind: 'Tools', amount: 33 } }), opened = entry({ label: 'New site', opened: { id: 'sitex', budget: 88333 } })
await save(owner, [bill, far, near, opened, paid])
const seen = JSON.stringify((await call(sup, 'get_book')).list)
assert.ok(!/99111|77222|88333|55321|Crane/.test(seen)); assert.ok(seen.includes('Tools for Saphale')); ok("bills, budgets, day rates and other sites' expenses are left out of the list")

// Sending twice, undoing, and the order of things
const twice = entry({ label: 'Twice', progress: { site: 'saphale', done: 62 } })
await save(sup, [twice]); got = await save(sup, [twice])
assert.equal(got.list.filter((a) => a.id === twice.id).length, 1); ok('sending the same change twice counts once')
await save(sup, [], [near.id]); assert.ok((await call(owner, 'get_book')).list.some((a) => a.id === near.id)); ok("a supervisor can't undo the office's change")
await save(sup, [], [twice.id]); assert.ok(!(await call(owner, 'get_book')).list.some((a) => a.id === twice.id)); ok('and can undo their own')
const ghost = entry({ progress: { site: 'saphale', done: 63 } })
await save(sup, [], [ghost.id]); got = await save(sup, [ghost]); assert.ok(!got.list.some((a) => a.id === ghost.id)); ok('a change undone before it arrives stays undone')
await Promise.all(Array.from({ length: 12 }, (_, i) => save(i % 2 ? sup : owner, [entry({ label: `Rush ${i}`, progress: { site: 'saphale', done: i } })])))
const a = await call(owner, 'get_book'), b = await call(sup, 'get_book')
assert.equal(a.list.filter((x) => x.label.startsWith('Rush')).length, 12)
assert.deepEqual(a.list.filter((x) => x.label.startsWith('Rush')).map((x) => x.id), b.list.filter((x) => x.label.startsWith('Rush')).map((x) => x.id)); ok('12 changes at once all land, in the same order for everyone')
await refuses(() => call(owner, 'save_changes', { p_day: '2020-01-01', p_add: [entry({})] }), /day_closed/, 'a closed day takes nothing more')

// Staying in one's own company, and one's own job
assert.ok(!JSON.stringify(await call(rival, 'get_book')).includes('Virar'))
for (const t of ['members', 'invites', 'pulses', 'photos']) {
  const { data } = await rival.from(t).select('*')
  assert.ok((data ?? []).every((r) => r.name === 'Rival' || t === 'pulses'), t); assert.ok((data ?? []).length <= 1)
}
ok('another company sees none of it')
for (const c of [owner, sup, rival, fresh()]) for (const t of ['books', 'changes', 'closed_days', 'companies']) assert.notEqual((await c.from(t).select('*').limit(1)).error, null)
ok('nobody can read the book tables directly')
for (const [t, row] of [['members', { role: 'owner' }], ['pulses', { version: 9 }]]) assert.notEqual((await sup.from(t).update(row).not('company_id', 'is', null)).error, null)
assert.notEqual((await sup.from('invites').insert({ code: 'X', name: 'xx', role: 'manager' })).error, null); ok("nobody can promote themselves or write to the team tables")
assert.equal((await sup.from('invites').select('*')).data.length, 0)
const people = (await owner.from('members').select('*')).data, supId = people.find((p) => p.role === 'supervisor').user_id, ownerId = people.find((p) => p.role === 'owner').user_id
for (const [name, args] of [['create_invite', { p_name: 'xx', p_role: 'manager' }], ['set_member', { p_user: supId, p_role: 'manager' }], ['remove_member', { p_user: ownerId }], ['replace_records', { p_records: records }]]) await refuses(() => call(sup, name, args), /owners_only/, `a supervisor can't ${name}`)
for (const [name, args] of [['server_book', { p_user: ownerId }], ['server_take_invite', { p_code: 'X', p_user: supId, p_name: 'x' }], ['server_peek_invite', { p_code: 'X' }], ['server_open_day', { p_company: ownerId, p_from: day, p_version: 1, p_to: day, p_records: {} }]])
  await refuses(() => call(owner, name, args), /permission denied/, `${name} is only for the server`)
await refuses(() => call(fresh(), 'get_book'), /permission denied/, 'signed out, there is nothing to call')
await call(rival, 'remove_member', { p_user: supId }); assert.ok(await call(sup, 'get_book')); ok("another owner can't remove them")

// Photos
const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), company = theirs.company.id
const photo = async (c, subject, folder = company) => {
  const id = crypto.randomUUID(), path = `${folder}/${id}.jpg`
  const up = await c.storage.from('photos').upload(path, jpeg, { contentType: 'image/jpeg' })
  if (up.error) return up.error
  return (await c.from('photos').insert({ id, company_id: folder, subject, path })).error
}
assert.equal(await photo(sup, 'site:saphale'), null); assert.notEqual(await photo(sup, 'site:virar'), null); ok('a supervisor adds photos only to their own site')
assert.notEqual(await photo(rival, 'site:virar'), null); assert.equal((await rival.storage.from('photos').list(company)).data?.length ?? 0, 0); ok('another company cannot add or list photos')
assert.equal(await photo(owner, 'site:saphale'), null)
const ofOwner = (await owner.from('photos').select('*').eq('added_by', ownerId)).data[0]
assert.equal((await sup.from('photos').delete().eq('id', ofOwner.id).select()).data.length, 0); ok("a supervisor can't remove the office's photo")
assert.ok((await sup.storage.from('photos').createSignedUrl(ofOwner.path, 60)).data?.signedUrl)
assert.notEqual((await fetch(`${URL}/storage/v1/object/public/photos/${ofOwner.path}`)).status, 200); ok('photo files are private')

// Closing the day
const back = '2026-12-01'
const sql = (q) => execSync(`docker exec -i supabase_db_nirmaan psql -U postgres -v ON_ERROR_STOP=1 -tA`, { input: q }).toString().trim()
sql(`update public.books set day='${back}' where company_id='${company}'; update public.changes set day='${back}' where company_id='${company}';`)
const opens = await Promise.all([sup, owner, sup].map((c) => c.functions.invoke('open-day', { body: {} })))
assert.ok(opens.every((o) => !o.error && o.data.day === day), JSON.stringify(opens.map((o) => o.data ?? o.error?.message)))
const next = await call(owner, 'get_book')
assert.equal(next.day, day); assert.equal(next.records.rates.mason, 66123); assert.equal(next.list.length, 0); assert.ok(next.records.sites.some((s) => s.id === 'virar')); assert.equal(sql(`select count(*) from public.closed_days where company_id='${company}'`), '1')
ok('three phones open the morning at once: the day is closed exactly once, by whoever is first')
assert.equal((await fresh().functions.invoke('open-day', { body: {} })).response?.status ?? 401, 401); ok('opening a day needs someone signed in')

// Leaving the team
await call(owner, 'set_member', { p_user: supId, p_role: 'supervisor', p_sites: ['virar'] })
assert.deepEqual((await call(sup, 'get_book')).me.sites, ['virar'])
await call(owner, 'remove_member', { p_user: supId })
assert.equal(await call(sup, 'get_book'), null); await refuses(() => save(sup, []), /not_a_member/, 'someone taken off the team is out at once')
const second = await call(owner, 'create_invite', { p_name: 'Sunita', p_role: 'manager' })
await call(sup, 'accept_invite', { p_code: second }); assert.equal((await call(sup, 'get_book')).records.cash.bank, next.records.cash.bank); ok('and can be added back with a new code, as a manager who sees the money')

process.stdout.write(`\n${n} checks passed\n`)
process.exit(0)
