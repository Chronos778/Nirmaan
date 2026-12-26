import { createServer } from 'node:http'
import { request as rawRequest } from 'node:http'
import { afterEach, expect, test } from 'vitest'
import { API_PORT, checkCallsConfig, createCaller } from './calls.js'

const config = { accountSid: 'AC' + 'a'.repeat(32), authToken: 'b'.repeat(32), from: '+15550001111', phones: { 1: '+919876543210' } }
const open = []
afterEach(() => { for (const s of open.splice(0)) s.close() })

async function setup(extra = {}) {
  const sent = []
  let time = 0
  const caller = createCaller({
    ...config, publicUrl: 'https://x.example', log: () => {}, now: () => time,
    request: async (url, init) => { sent.push(Object.fromEntries(init.body)); return { ok: true } }, ...extra,
  })
  const run = async (handler) => { const s = createServer(handler); open.push(s); await new Promise((r) => s.listen(0, '127.0.0.1', r)); return s.address().port }
  const apiPort = await run(caller.api), hookPort = await run(caller.hook)
  // The Host header can't be set with fetch.
  const api = (method, body, headers = {}) => new Promise((resolve, reject) => {
    const q = rawRequest({ port: apiPort, host: '127.0.0.1', path: '/calls', method, headers: { host: '127.0.0.1:' + API_PORT, origin: 'http://localhost:5173', 'content-type': 'application/json', ...headers } }, async (r) => {
      let text = ''; for await (const c of r) text += c
      resolve({ status: r.statusCode, body: text ? JSON.parse(text) : null })
    })
    q.once('error', reject).end(body && JSON.stringify(body))
  })
  const hook = async (url, form = {}) => { const r = await fetch(`http://127.0.0.1:${hookPort}${new URL(url).pathname}`, { method: 'POST', body: new URLSearchParams(form) }); return { status: r.status, text: await r.text() } }
  return { sent, api, hook, later: (ms) => { time += ms } }
}
const ask = (id = 1) => ({ lang: 'hi', people: [{ id, text: 'नमस्ते <Ramesh> & co', told: 'mon virar 8' }] })

test('rings a listed phone, reads the message and records each key', async () => {
  for (const [key, answer] of [['1', 'coming'], ['2', 'cannot']]) {
    const { sent, api, hook } = await setup()
    expect((await api('POST', ask())).body.calls[1].answer).toBe('calling')
    expect(sent[0]).toMatchObject({ To: '+919876543210', From: '+15550001111' })
    const said = (await hook(sent[0].Url)).text
    expect(said).toContain('नमस्ते &lt;Ramesh&gt; &amp; co')
    const reply = said.match(/action="([^"]+)"/)[1]
    expect(reply).toMatch(/^https:\/\/x\.example\//)
    await hook(reply, { Digits: key })
    await hook(sent[0].StatusCallback, { CallStatus: 'completed' })
    expect((await api('GET')).body).toEqual({ phones: [1], calls: { 1: { answer, told: 'mon virar 8' } } })
  }
})

test('tells apart nobody picking up, pressing nothing and a wrong key', async () => {
  for (const [status, answer] of [['no-answer', 'missed'], ['busy', 'missed'], ['completed', 'silent']]) {
    const { sent, api, hook } = await setup()
    await api('POST', ask())
    expect((await hook(sent[0].Url.replace('/say', '/answer'), { Digits: '7' })).text).toContain('<Gather')
    await hook(sent[0].StatusCallback, { CallStatus: status })
    expect((await api('GET')).body.calls[1].answer).toBe(answer)
  }
})

test('never rings someone twice at once, or anyone not in the settings', async () => {
  const { sent, api, later } = await setup()
  await Promise.all([api('POST', ask()), api('POST', ask())])
  await api('POST', { lang: 'hi', people: [...ask().people, ...ask().people, ...ask(2).people] })
  expect(sent.length).toBe(1)
  later(6 * 60_000)
  expect((await api('GET')).body.calls[1].answer).toBe('missed')
  await api('POST', ask())
  expect(sent.length).toBe(2)
})

test('a refused call shows as not reached', async () => {
  const { api } = await setup({ request: async () => ({ ok: false, status: 400, json: async () => ({ code: 21219 }) }) })
  expect((await api('POST', ask())).body.calls[1].answer).toBe('missed')
})

test('other web pages, other hosts and guessed addresses get nothing', async () => {
  const { sent, api, hook } = await setup()
  expect((await api('POST', ask(), { origin: 'https://evil.example' })).status).toBe(403)
  expect((await api('POST', ask(), { host: 'evil.example:8792' })).status).toBe(403)
  expect((await api('POST', ask(), { 'content-type': 'text/plain' })).status).toBe(405)
  expect((await api('POST', { lang: 'hi', people: [{ id: 1, text: '', told: '' }] })).status).toBe(400)
  expect((await hook('https://x.example/guess/say')).status).toBe(404)
  expect(sent).toEqual([])
})

test('settings are checked before anything starts', () => {
  expect(() => checkCallsConfig(config)).not.toThrow()
  for (const bad of [{ accountSid: 'x' }, { authToken: '' }, { from: '123' }, { phones: {} }, { phones: { 1: '98765' } }]) {
    expect(() => checkCallsConfig({ ...config, ...bad })).toThrow()
  }
})
