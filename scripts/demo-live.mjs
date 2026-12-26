// `npm run demo:live`: puts a made-up contractor and supervisor on the real project, with logins you choose.
// It uses only what any visitor to the app can use: sign-up, and an invite code. Ordinary companies are not touched.
import { createClient } from '@supabase/supabase-js'
import { createInterface } from 'node:readline/promises'
import { COMPANY, records } from './demo-data.mjs'

const URL = process.env.DEMO_URL || 'https://aovylmesfaftooiypmpk.supabase.co'
const KEY = process.env.DEMO_KEY || 'sb_publishable_tpjZbTIU2EHhF1Xm3yXPkQ_1xetMNcW'
const ask = createInterface({ input: process.stdin, output: process.stdout })
const lines = ask[Symbol.asyncIterator]()
async function question(text) { process.stdout.write(text); return ((await lines.next()).value ?? '').trim() }
const stop = (why) => { console.error(`\n${why}`); process.exit(1) }
const fresh = () => createClient(URL, KEY, { auth: { persistSession: false, storageKey: Math.random().toString() } })

console.log('Demo logins for the live app. Use an email you can open for the contractor, and new passwords of 8 or more letters.\n')
const boss = { email: await question('Contractor email: '), password: await question('Contractor password (shows as you type): ') }
const sup = { email: await question('Supervisor email (a different one): '), password: await question('Supervisor password: ') }
ask.close()
if ([boss, sup].some((a) => !/^\S+@\S+\.\S+$/.test(a.email) || a.password.length < 8)) stop('Each needs an email address and a password of at least 8 characters.')
if (boss.email.toLowerCase() === sup.email.toLowerCase()) stop('The two emails must be different.')

const owner = fresh()
if ((await owner.auth.signInWithPassword(boss)).error) {
  const up = await owner.auth.signUp({ ...boss, options: { data: { name: 'Ganesh Patil' } } })
  if (up.error) stop(`Could not create the contractor: ${up.error.message}`)
  if (!up.data.session) stop('Open the confirmation link sent to the contractor email, then run this again with the same answers.')
}
const rpc = async (name, args) => { const { data, error } = await owner.rpc(name, args); if (error) stop(`${name}: ${error.message}`); return data }
const book = await rpc('get_book')
if (book && book.company.name !== COMPANY) stop(`That email already runs "${book.company.name}". Use a new one, so your real records are left alone.`)
if (!book) await rpc('create_company', { p_company: COMPANY, p_name: 'Ganesh Patil', p_records: await records(await rpc('today')) })

if (!(await fresh().auth.signInWithPassword(sup)).error) console.log('\nThe supervisor login already exists.')
else {
  const code = await rpc('create_invite', { p_name: 'Sunita Raut', p_role: 'supervisor', p_sites: ['saphale'] })
  const { error } = await fresh().functions.invoke('join', { body: { code, ...sup, name: 'Sunita Raut' } })
  if (error) stop(`Could not create the supervisor: ${(await error.context?.json?.().catch(() => null))?.error ?? error.message}`)
}
console.log('\nDone. Sign in at https://nirmaan-ops.vercel.app with either of the logins you just typed.')
