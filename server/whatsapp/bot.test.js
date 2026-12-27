import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { SAMPLE } from '../../src/domain/sample'
import { checkConfig, createBot, openBudget, textSender } from './bot.js'
import { connectApp } from './app.js'
import { createWebhook } from './webhook.js'

const phone = '15550000001'
const config = {
  email: 'bot@example.com', password: 'test-password', noPaymentMethod: true, phoneId: '100', accessToken: 'test', appSecret: 'secret', verifyToken: 'verify',
  contacts: { [phone]: { site: 'virar', lang: 'en', name: 'Supervisor' } },
}

test('fail closed without free-only confirmation and valid contact permissions', () => {
  expect(() => checkConfig(config)).not.toThrow()
  for (const change of [{ noPaymentMethod: false }, { accessToken: '' }, { password: '' }, { contacts: {} }, { contacts: { [phone]: { ...config.contacts[phone], site: [] } } },
    { contacts: { [phone]: { name: 'Test', lang: 'mr' } } }]) {
    expect(() => checkConfig({ ...config, ...change })).toThrow()
  }
  expect(() => openBudget(':memory:', 1001)).toThrow()
})

test('the rolling budget and replay protection survive a restart and a billing date change', ({ onTestFinished }) => {
  const dir = mkdtempSync(join(tmpdir(), 'wa-budget-'))
  const file = join(dir, 'log.sqlite')
  const start = Date.UTC(2026, 0, 31)
  let budget = openBudget(file, 2)
  onTestFinished(() => { budget.close(); rmSync(dir, { recursive: true, force: true }) })
  expect(budget.claim('one', start)).toBe(true)
  budget.close()
  budget = openBudget(file, 2)
  expect(budget.claim('one', start)).toBe(false)
  expect(budget.claim('two', start + 1)).toBe(true)
  expect(budget.claim('three', Date.UTC(2026, 1, 1))).toBe(false)
  expect(budget.claim('three', start + 32 * 86400000 + 1)).toBe(true)
})

/** Answers like the database functions the app calls. The rules on who may do what are tested on the real one, in supabase/checks. */
function company() {
  const book = { day: SAMPLE.today, version: 1, edition: 1, records: SAMPLE, list: [], refuse: false }
  const gone = new Set(), token = ['{"alg":"HS256"}', '{"sub":"bot"}'].map(x => Buffer.from(x).toString('base64url')).join('.') + '.eA'
  function change({ add = [], remove = [], records }) {
    const before = JSON.stringify(book.list)
    for (const id of remove) gone.add(id)
    book.list = book.list.filter(a => !gone.has(a.id))
    for (const a of add) if (!gone.has(a.id) && !book.list.some(x => x.id === a.id)) book.list.push(a)
    if (records) Object.assign(book, { records, list: [], edition: book.edition + 1 })
    if (records || JSON.stringify(book.list) !== before) book.version++
  }
  async function handler(req, res) {
    let text = ''
    for await (const part of req) text += part
    const say = (code, body) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body))
    const sent = JSON.parse(text || '{}')
    if (req.url === '/auth/v1/token?grant_type=password') {
      if (sent.password !== config.password) return say(400, { code: 'invalid_credentials', message: 'Invalid login credentials' })
      return say(200, { access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, user: { id: 'bot' } })
    }
    if (req.headers.authorization !== 'Bearer ' + token) return say(401, { message: 'not_signed_in' })
    if (req.url === '/rest/v1/rpc/get_book') return say(200, { ...book, today: book.day, company: { id: 'c', name: 'Test' }, me: { id: 'bot', name: 'WhatsApp', role: 'manager', sites: [] } })
    if (req.url !== '/rest/v1/rpc/save_changes') return say(404, { message: 'not_found' })
    if (sent.p_day !== book.day) return say(400, { message: 'day_closed' })
    const refused = book.refuse ? sent.p_add.map(({ id, label }) => ({ id, label, why: 'Only the office can do this' })) : []
    if (!book.refuse) change({ add: sent.p_add.map(a => ({ ...a, by: 'WhatsApp' })), remove: sent.p_remove })
    say(200, { version: book.version, edition: book.edition, refused, list: book.list })
  }
  return { book, change, handler }
}

async function fixture(onTestFinished, limit = 1000) {
  const servers = [], { book, change, handler } = company()
  const budget = openBudget(':memory:', limit)
  onTestFinished(() => {
    for (const server of servers) { server.closeAllConnections(); server.close() }
    budget.close()
  })
  async function listen(handler) {
    const server = createServer(handler)
    servers.push(server)
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    return 'http://127.0.0.1:' + server.address().port
  }
  const url = await listen(handler), define = { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url) }
  const app = await connectApp(config, define)
  const outbound = vi.fn(async () => new Response('{}'))
  const send = textSender(config, outbound)
  const onMessage = createBot({ app, contacts: config.contacts, budget, send })
  const endpoint = await listen(createWebhook({ ...config, onMessage })) + '/webhook'
  async function chat(id, body, from = phone) {
    const message = { id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', from, text: { body } }
    const value = { metadata: { phone_number_id: config.phoneId }, messages: [message] }
    const bytes = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value }] }] })
    const signature = createHmac('sha256', config.appSecret).update(bytes).digest('hex')
    const res = await fetch(endpoint, { method: 'POST', body: bytes, headers: { 'x-hub-signature-256': 'sha256=' + signature } })
    expect(res.status).toBe(200)
    const last = outbound.mock.calls.at(-1)
    return last && JSON.parse(last[1].body).text.body
  }
  return { app, outbound, change, chat, book, define }
}

const confirm = text => text.match(/yes \d{4}/)[0]

test('a signed delivery and confirmation reach office exactly once, and undo stays undone', async ({ onTestFinished }) => {
  const { chat, app, outbound, change, book } = await fixture(onTestFinished)
  await chat('a', 'summary', '15550000002')
  expect(outbound).not.toHaveBeenCalled()
  const yes = confirm(await chat('b', 'received 50 cement bags at Virar'))
  expect((await app.snapshot()).state).toHaveLength(0)
  await Promise.all([chat('c', yes), chat('c', yes)])
  const { state } = await app.snapshot()
  expect(state).toHaveLength(1)
  expect(state[0]).toMatchObject({ by: 'WhatsApp', label: expect.stringMatching(/ \(Supervisor\)$/), bought: { site: 'virar', qty: 50, item: 'cement' } })
  expect(book.list).toHaveLength(1)
  expect(outbound).toHaveBeenCalledTimes(2)
  const [target, request] = outbound.mock.calls[1]
  expect(target).toMatch(/^https:\/\/graph.facebook.com\/v[0-9.]+\/100\/messages$/)
  expect(request.headers.Authorization).toBe('Bearer test')
  expect(JSON.parse(request.body)).toEqual({ messaging_product: 'whatsapp', recipient_type: 'individual', to: phone, type: 'text',
    text: { preview_url: false, body: expect.stringContaining('Saved') } })
  expect(await chat('d', 'status')).toContain('Cement (bags) 190')
  change({ remove: [state[0].id] })
  await chat('c', yes)
  expect(await chat('e', 'status')).toContain('Cement (bags) 140')
  expect((await app.snapshot()).state).toHaveLength(0)
})

test('a change by someone else, or a refusal by the database, means nothing is confirmed', async ({ onTestFinished }) => {
  const { chat, app, change, book } = await fixture(onTestFinished)
  const yes = confirm(await chat('a', 'absent 1'))
  change({ add: [{ moves: [], transfers: [], label: 'Another report', by: 'Phone', at: 1, id: 'other' }] })
  expect(await chat('b', yes)).toContain('Nothing confirmed')
  book.refuse = true
  expect(await chat('c', confirm(await chat('d', 'absent 1')))).toContain('Nothing confirmed')
  book.refuse = false
  expect(await chat('e', confirm(await chat('f', 'absent 1')))).toContain('Saved')
  expect(await chat('g', 'attendance')).toContain('1 Ramesh Yadav · absent')
  expect((await app.snapshot()).state).toHaveLength(2)
})

test('new records are used at once, and a wrong password opens nothing', async ({ onTestFinished }) => {
  const { chat, change, define } = await fixture(onTestFinished)
  const yes = confirm(await chat('a', 'receive cement 10'))
  const site = { ...SAMPLE.sites.find(s => s.id === 'virar'), name: 'Test Site', stock: { cement: { have: 12, days: 1, perDay: 1 } } }
  change({ records: { ...SAMPLE, sites: [site], workers: SAMPLE.workers.slice(0, 1) } })
  expect(await chat('b', yes)).toContain('Nothing confirmed')
  expect(await chat('c', 'status Test Site')).toContain('Cement (bags) 12')
  expect(await chat('d', confirm(await chat('e', 'receive cement 2 Test Site')))).toContain('Saved')
  expect(await chat('f', 'status')).toContain('Cement (bags) 14')
  await expect(connectApp({ ...config, password: 'wrong' }, define)).rejects.toThrow()
})

test('when the last reply is used up, confirmation cannot write or send', async ({ onTestFinished }) => {
  const { chat, app, outbound } = await fixture(onTestFinished, 1)
  const yes = confirm(await chat('a', 'receive cement 50'))
  await chat('b', yes)
  expect(outbound).toHaveBeenCalledTimes(1)
  expect((await app.snapshot()).state).toHaveLength(0)
})
