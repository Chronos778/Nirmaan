import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openBudget } from './bot.js'
import { checkOpenwaConfig, connectOpenwa, createOpenwaServer } from './openwa.js'
import { createPracticeBot } from './practice.js'

const phone = '919876543210', secret = 's'.repeat(32)
const config = { apiKey: 'k'.repeat(32), secret, spareNumber: true, contacts: { [phone]: { name: 'Supervisor', site: 'virar', lang: 'en' } } }
let server, base, budget, calls, sessions, hooks, gateway

beforeEach(async () => {
  budget = openBudget(':memory:', 20)
  calls = []; sessions = []; hooks = []
  gateway = connectOpenwa(config, async (url, { method, headers, body }) => {
    const path = url.replace('http://127.0.0.1:2785/api', ''), sent = body && JSON.parse(body)
    expect(headers['X-API-Key']).toBe(config.apiKey)
    calls.push({ route: method + ' ' + path, sent })
    const say = value => ({ ok: true, status: 200, json: async () => value })
    if (path === '/sessions?name=nirmaan') return say(sessions)
    if (path === '/sessions') { sessions = [{ id: 'S1', status: 'created' }]; return say(sessions[0]) }
    if (path === '/sessions/S1/start') sessions[0].status = 'qr_ready'
    if (path === '/sessions/S1/webhooks') { if (method === 'GET') return say(hooks); hooks.push({ id: 'H1', url: sent.url }) }
    if (method === 'DELETE') { hooks = []; return { ok: true, status: 204 } }
    return say(path.endsWith('/qr') ? { qrCode: 'data:image/png;base64,QR' } : {})
  })
  const onMessage = await createPracticeBot({ contacts: config.contacts, budget, send: gateway.send })
  server = createServer(createOpenwaServer({ secret, onMessage, gateway }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})
afterEach(async () => {
  budget.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
})

let n = 0
function message(body, change = {}, key = secret) {
  const data = { id: 'M' + ++n, from: phone + '@c.us', chatId: phone + '@c.us', body, type: 'text', timestamp: Math.floor(Date.now() / 1000), fromMe: false, isGroup: false, ...change }
  const text = JSON.stringify({ event: 'message.received', sessionId: 'S1', data })
  return fetch(base + '/openwa', { method: 'POST', body: text, headers: { 'x-openwa-signature': 'sha256=' + createHmac('sha256', key).update(text).digest('hex') } })
}
const texts = () => calls.filter(call => call.route.endsWith('/send-text')).map(call => call.sent)
const replies = count => vi.waitFor(() => expect(texts()).toHaveLength(count))

test('links a number, and a restart replaces the webhook without a second session', async () => {
  await gateway.start()
  expect(calls.map(call => call.route)).toEqual(['GET /sessions?name=nirmaan', 'POST /sessions', 'GET /sessions/S1/webhooks', 'POST /sessions/S1/webhooks', 'POST /sessions/S1/start'])
  expect(calls[3].sent).toEqual({ url: 'http://127.0.0.1:8790/openwa', events: ['message.received'], secret })
  expect(await (await fetch(base + '/link')).text()).toContain('base64,QR')
  sessions[0].status = 'ready'
  expect(await (await fetch(base + '/link')).text()).toContain('is linked')
  calls = []
  await gateway.start()
  expect(calls.map(call => call.route)).toEqual(['GET /sessions?name=nirmaan', 'GET /sessions/S1/webhooks', 'DELETE /sessions/S1/webhooks/H1', 'POST /sessions/S1/webhooks'])
})

test('confirms a change, finds a hidden number, and ignores everything else', async () => {
  await gateway.start()
  await message('receive cement 50', { id: 'A' })
  await replies(1)
  expect(texts()[0].chatId).toBe(phone + '@c.us')
  const code = texts()[0].text.match(/yes \d{4}/)[0]
  await message('receive cement 50', { id: 'A' })
  for (const change of [{ fromMe: true }, { isGroup: true }, { type: 'image' }, { from: '15550000099@c.us' }, { from: '123@g.us' }, { from: '555@lid', isLidSender: true, senderPhone: null },
    { timestamp: Math.floor(Date.now() / 1000) - 400 }]) await message('help', change)
  await message(code, { from: '555@lid', isLidSender: true, senderPhone: phone })
  await replies(2)
  expect(texts()[1]).toMatchObject({ chatId: phone + '@c.us', text: expect.stringContaining('Saved') })
})

test('refuses unsigned requests and unsafe settings', async () => {
  expect((await message('help', {}, 'wrong')).status).toBe(403)
  expect((await fetch(base + '/openwa', { method: 'POST', body: '{}' })).status).toBe(403)
  expect((await fetch(base + '/openwa')).status).toBe(405)
  expect((await fetch(base + '/other')).status).toBe(404)
  expect(() => checkOpenwaConfig(config, { demo: true })).not.toThrow()
  expect(() => checkOpenwaConfig(config)).toThrow('Nirmaan')
  for (const patch of [{ spareNumber: false }, { apiKey: 'short' }, { secret: undefined }, { contacts: {} }]) expect(() => checkOpenwaConfig({ ...config, ...patch }, { demo: true })).toThrow()
})
