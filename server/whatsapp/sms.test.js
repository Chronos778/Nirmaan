import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openBudget } from './bot.js'
import { createPracticeBot } from './practice.js'
import { checkSmsConfig, connectPhone, createSmsWebhook, smsSender, smsText } from './sms.js'

const phone = '919876543210', signingKey = 'test-key'
const config = {
  username: 'USER', gatewayPassword: 'pass', signingKey, webhookUrl: 'https://example.trycloudflare.com/sms',
  contacts: { [phone]: { name: 'Supervisor', site: 'virar', lang: 'en' }, 919876500000: { name: 'Manager', site: '*', lang: 'mr' } },
}
let server, url, budget, sent

beforeEach(async () => {
  budget = openBudget(':memory:', 20)
  sent = []
  const send = smsSender(config, async (to, init) => { sent.push({ to, ...init, body: JSON.parse(init.body) }); return { ok: true } })
  server = createServer(createSmsWebhook({ signingKey, onMessage: await createPracticeBot({ contacts: config.contacts, budget, send }) }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${server.address().port}/sms`
})
afterEach(async () => {
  budget.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
})

function text(message, { sender = '+' + phone, receivedAt = new Date().toISOString(), key = signingKey, at = Date.now(), event = 'sms:received' } = {}) {
  const body = JSON.stringify({ id: 'x', event, payload: { messageId: '1', sender, message, receivedAt } })
  const stamp = String(Math.floor(at / 1000))
  return fetch(url, { method: 'POST', body, headers: { 'x-timestamp': stamp, 'x-signature': createHmac('sha256', key).update(body + stamp).digest('hex') } })
}
const replies = n => vi.waitFor(() => expect(sent).toHaveLength(n))
const last = () => sent.at(-1).body.textMessage.text

test('a delivery is confirmed by text, and a repeated or unwanted text does nothing', async () => {
  const receivedAt = new Date().toISOString()
  expect((await text('receive cement 50', { receivedAt })).status).toBe(200)
  await replies(1)
  expect(sent[0]).toMatchObject({
    to: 'https://api.sms-gate.app/3rdparty/v1/messages', headers: { Authorization: 'Basic ' + btoa('USER:pass') },
    body: { phoneNumbers: ['+' + phone], ttl: 300 },
  })
  const code = last().match(/yes \d{4}/)[0]
  await text('receive cement 50', { receivedAt })
  await text('help', { sender: '+15550000099' })
  await text('help', { sender: 'VM-HDFCBK' })
  await text('help', { receivedAt: new Date(Date.now() - 400_000).toISOString() })
  await text('help', { receivedAt: 'yesterday' })
  await text('help', { event: 'sms:delivered' })
  await text(code)
  await replies(2)
  expect(last()).toContain('Saved')
  await text('status Virar')
  await replies(3)
  expect(last()).toContain('Cement (bags) 190')
})

test('refuses texts the phone did not sign, or signed long ago', async () => {
  expect((await text('help', { key: 'wrong' })).status).toBe(403)
  expect((await text('help', { at: Date.now() - 400_000 })).status).toBe(403)
  expect((await fetch(url, { method: 'POST', body: '{}' })).status).toBe(403)
  expect((await fetch(url)).status).toBe(405)
  expect((await fetch(url.replace('/sms', '/other'), { method: 'POST' })).status).toBe(404)
  expect(sent).toHaveLength(0)
})

test('replies stay within four texts and keep the confirm code', async () => {
  expect(smsText('Virar · Cement 20 → 70')).toBe('Virar - Cement 20 to 70')
  expect(smsText('a'.repeat(999))).toHaveLength(612)
  expect(smsText('स्थिती '.repeat(99)).length).toBeLessThanOrEqual(268)
  await text('आले सिमेंट ५० विरार', { sender: '+919876500000' })
  await replies(1)
  expect(last()).toMatch(/हो \d{4}/)
})

test('checks the settings, and gives the phone our address', async () => {
  expect(() => checkSmsConfig(config, { demo: true })).not.toThrow()
  expect(() => checkSmsConfig({ ...config, gateway: 'http://192.168.1.5:8080' }, { demo: true })).not.toThrow()
  const cable = { ...config, gateway: 'http://127.0.0.1:8789', webhookUrl: 'http://127.0.0.1:8788/sms' }
  expect(() => checkSmsConfig(cable, { demo: true })).not.toThrow()
  expect(() => checkSmsConfig({ ...cable, gateway: undefined }, { demo: true })).toThrow('webhookUrl')
  expect(() => checkSmsConfig(config)).toThrow('Nirmaan')
  for (const patch of [{ signingKey: '' }, { contacts: {} }, { gateway: 'http://example.com' }, { gateway: 'http://10.evil.com' },
    { webhookUrl: 'http://example.com/sms' }, { webhookUrl: 'https://example.com/webhook' }]) {
    expect(() => checkSmsConfig({ ...config, ...patch }, { demo: true })).toThrow()
  }
  const request = vi.fn(async () => ({ ok: false, status: 401 }))
  await expect(connectPhone(config, request)).rejects.toThrow('401')
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ id: 'nirmaan-sms', url: config.webhookUrl, event: 'sms:received' })
})
