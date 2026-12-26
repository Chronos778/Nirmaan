import { createHmac } from 'node:crypto'
import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createWebhook } from './webhook.js'

const verifyToken = 'test-verify', appSecret = 'test-secret', phoneId = '123456'
let server, base, onMessage

beforeEach(async () => {
  onMessage = vi.fn(async () => {})
  server = createServer(createWebhook({ verifyToken, appSecret, phoneId, onMessage }))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
})

afterEach(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})

const now = () => String(Math.floor(Date.now() / 1000))
const raw = (value) => JSON.stringify(value)
const sign = (body, secret = appSecret) => `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
const post = (path, body, headers = {}) => fetch(`${base}${path}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body,
})
const postSigned = (body, { path = '/webhook', secret = appSecret } = {}) => post(path, body, { 'x-hub-signature-256': sign(body, secret) })

const textMessage = (id, body = `Hello ${id}`, extra = {}) => ({
  from: '919876543210',
  id,
  timestamp: now(),
  type: 'text',
  text: { body },
  ...extra,
})
const messageValue = (messages, phone = phoneId) => ({
  messaging_product: 'whatsapp',
  metadata: { display_phone_number: '15550001111', phone_number_id: phone },
  messages,
})
const payload = (messages, { phone = phoneId, object = 'whatsapp_business_account', field = 'messages' } = {}) => ({
  object,
  entry: [{ changes: [{ field, value: messageValue(messages, phone) }] }],
})

test('GET /webhook answers Meta verification only with the configured token', async () => {
  const query = (token) => new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': token, 'hub.challenge': 'challenge-42' })
  const ok = await fetch(`${base}/webhook?${query(verifyToken)}`)
  expect(ok.status).toBe(200)
  expect(await ok.text()).toBe('challenge-42')
  expect((await fetch(`${base}/webhook?${query('wrong-token')}`)).status).toBe(403)
})

test('returns 404 for paths other than /webhook', async () => {
  const body = raw(payload([textMessage('wrong-path')]))
  expect((await fetch(`${base}/other`)).status).toBe(404)
  expect((await fetch(`${base}/webhook/extra`)).status).toBe(404)
  expect((await postSigned(body, { path: '/other' })).status).toBe(404)
  expect(onMessage).not.toHaveBeenCalled()
})

test('POST /webhook verifies the HMAC over the raw body and rejects missing or wrong signatures', async () => {
  const body = '{ "object": "whatsapp_business_account", "entry": [] }' // Whitespace makes the exact signed bytes matter.
  expect((await postSigned(body)).status).toBe(200)
  expect((await postSigned(body, { secret: 'wrong-secret' })).status).toBe(403)
  expect((await post('/webhook', body)).status).toBe(403)
})

test('a correctly signed body that is not valid JSON is 400', async () => {
  const res = await postSigned('{"object":')
  expect(res.status).toBe(400)
  expect(onMessage).not.toHaveBeenCalled()
})

test('dispatches only matching raw text messages, including several messages and entries', async () => {
  const first = textMessage('m1', 'First')
  const second = textMessage('m2', 'Second')
  const third = textMessage('m3', 'Third')
  const image = { from: '919876543210', id: 'm-image', timestamp: now(), type: 'image', image: { id: 'img-1' } }
  const stale = textMessage('m-stale', 'Old', { timestamp: '1' })
  const future = textMessage('m-future', 'Future', { timestamp: String(Number(now()) + 600) })
  const group = textMessage('m-group', 'hello', { group_id: 'group' })
  const numericTimestamp = textMessage('m-number', 'Number', { timestamp: Number(now()) })
  const noBody = { from: '919876543210', id: 'm-no-body', timestamp: now(), type: 'text', text: {} }
  const noId = { from: '919876543210', timestamp: now(), type: 'text', text: { body: 'No id' } }
  const wrongPhone = textMessage('m-wrong-phone')
  const wrongField = textMessage('m-wrong-field')
  const body = raw({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          { field: 'messages', value: messageValue([first, image, stale, future, group, numericTimestamp, noBody, noId, second]) },
          { field: 'messages', value: messageValue([wrongPhone], '999999') },
          { field: 'message_template_status_update', value: messageValue([wrongField]) },
        ],
      },
      { changes: [{ field: 'messages', value: messageValue([third]) }] },
    ],
  })
  expect((await postSigned(body)).status).toBe(200)
  expect(onMessage).toHaveBeenCalledTimes(3)
  expect(onMessage.mock.calls.map(([message]) => message)).toEqual([first, second, third])
})

test('ignores statuses and payloads for another object with 200', async () => {
  const statuses = raw({
    object: 'whatsapp_business_account',
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          messaging_product: 'whatsapp',
          metadata: { phone_number_id: phoneId },
          statuses: [{ id: 'wamid.status', status: 'delivered', timestamp: now(), recipient_id: '919876543210' }],
        },
      }],
    }],
  })
  const wrongObject = raw(payload([textMessage('m-wrong-object')], { object: 'page' }))
  expect((await postSigned(statuses)).status).toBe(200)
  expect((await postSigned(wrongObject)).status).toBe(200)
  expect(onMessage).not.toHaveBeenCalled()
})
