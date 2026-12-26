import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { openBudget } from './bot.js'
import { createPracticeBot } from './practice.js'
import { checkTwilioConfig, createTwilioWebhook, twilioSignature, twimlReply, xmlEscape } from './twilio.js'

const authToken = 'test-twilio-auth-token'
const webhookUrl = 'https://example.trycloudflare.com/webhook'
const sandboxNumber = 'whatsapp:+14155238886'
const userPhone = '919876543210'

let server, base, budget, replies, onMessage

beforeEach(async () => {
  budget = openBudget(':memory:', 5)
  replies = new Map()
  onMessage = await createPracticeBot({
    contacts: { [userPhone]: { name: 'Supervisor', site: 'virar', lang: 'en' } },
    budget,
    send: async (msg, text) => { replies.set(msg.id, text) },
  })
  server = createServer(createTwilioWebhook({
    authToken,
    webhookUrl,
    sandboxNumber,
    onMessage,
    takeReply: id => {
      const text = replies.get(id) ?? ''
      replies.delete(id)
      return text
    },
  }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

afterEach(async () => {
  budget.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
})

function sendForm(fields, { path = '/webhook', token = authToken, overrideSig, contentType = 'application/x-www-form-urlencoded' } = {}) {
  const params = new URLSearchParams(fields)
  const sig = overrideSig ?? twilioSignature(token, webhookUrl, params)
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': contentType, ...(sig ? { 'x-twilio-signature': sig } : {}) },
    body: params.toString(),
  })
}

test('validates Twilio config and rejects unsafe or missing fields', () => {
  const valid = {
    authToken,
    webhookUrl,
    sandboxNumber,
    noPaymentMethod: true,
    contacts: { [userPhone]: { name: 'Test', site: 'virar', lang: 'en' } },
  }
  expect(() => checkTwilioConfig(valid, { demo: true })).not.toThrow()
  expect(() => checkTwilioConfig(valid)).toThrow('Nirmaan')
  for (const patch of [
    { authToken: '' },
    { webhookUrl: 'http://example.trycloudflare.com/webhook' },
    { webhookUrl: 'https://example.trycloudflare.com/other' },
    { webhookUrl: 'https://example.trycloudflare.com/webhook?a=1' },
    { noPaymentMethod: false },
    { sandboxNumber: 'invalid' },
  ]) {
    expect(() => checkTwilioConfig({ ...valid, ...patch }, { demo: true })).toThrow()
  }
})

test('rejects invalid signatures, wrong paths, wrong methods, and wrong content types', async () => {
  const fields = { From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM1', Body: 'help' }
  expect((await fetch(`${base}/webhook`)).status).toBe(405)
  expect((await sendForm(fields, { path: '/other' })).status).toBe(404)
  expect((await sendForm(fields, { token: 'wrong-token' })).status).toBe(403)
  expect((await sendForm(fields, { overrideSig: '' })).status).toBe(403)
  expect((await sendForm(fields, { contentType: 'application/json' })).status).toBe(415)
})

test('replies with signed TwiML XML, escapes text, deduplicates MessageSid, and handles Hindi/Marathi', async () => {
  const first = await sendForm({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM100', Body: 'receive cement 50' })
  expect(first.status).toBe(200)
  expect(first.headers.get('content-type')).toContain('text/xml')
  const firstXml = await first.text()
  expect(firstXml).toContain('<Message>Demo · Sample data')
  const code = firstXml.match(/yes (\d{4})/)[0]

  const dup = await sendForm({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM100', Body: 'receive cement 50' })
  expect(await dup.text()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response/>')

  const confirm = await sendForm({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM101', Body: code })
  expect(await confirm.text()).toContain('Saved')

  const status = await sendForm({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM102', Body: 'स्थिति विरार' })
  expect(await status.text()).toContain('Cement (bags) 190')

  const unlisted = await sendForm({ From: 'whatsapp:+15550000099', To: sandboxNumber, MessageSid: 'SM103', Body: 'help' })
  expect(await unlisted.text()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response/>')

  const wrongTo = await sendForm({ From: `whatsapp:+${userPhone}`, To: 'whatsapp:+14155230000', MessageSid: 'SM104', Body: 'help' })
  expect(await wrongTo.text()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response/>')

  const media = await sendForm({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SM105', Body: 'help', NumMedia: '1' })
  expect(await media.text()).toBe('<?xml version="1.0" encoding="UTF-8"?><Response/>')
})

test('escapes XML characters and caps TwiML reply length to 1600 characters', () => {
  expect(xmlEscape(`<tag attr="1">'&'`)).toBe('&lt;tag attr=&quot;1&quot;&gt;&apos;&amp;&apos;')
  const long = twimlReply('a'.repeat(2000))
  const inner = long.match(/<Message>(.*)<\/Message>/s)[1]
  expect(inner.length).toBe(1600)
  expect(inner.endsWith('…')).toBe(true)
})

test('calls onMessage with normalized payload and returns 503 on unexpected error', async () => {
  const spy = vi.fn(async () => { throw new Error('boom') })
  const errServer = createServer(createTwilioWebhook({ authToken, webhookUrl, sandboxNumber, onMessage: spy, takeReply: () => '' }))
  await new Promise(resolve => errServer.listen(0, '127.0.0.1', resolve))
  try {
    const params = new URLSearchParams({ From: `whatsapp:+${userPhone}`, To: sandboxNumber, MessageSid: 'SMERR', Body: 'help' })
    const res = await fetch(`http://127.0.0.1:${errServer.address().port}/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': twilioSignature(authToken, webhookUrl, params) },
      body: params.toString(),
    })
    expect(res.status).toBe(503)
    expect(spy).toHaveBeenCalledTimes(1)
  } finally {
    errServer.closeAllConnections()
    await new Promise(resolve => errServer.close(resolve))
  }
})
