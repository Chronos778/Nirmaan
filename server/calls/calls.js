import { randomBytes } from 'node:crypto'
import { xmlEscape } from '../whatsapp/twilio.js'

export const API_PORT = 8792, HOOK_PORT = 8791
const VOICE = { en: ['en-IN', 'Google.en-IN-Standard-A'], hi: ['hi-IN', 'Google.hi-IN-Standard-A'], mr: ['mr-IN', 'Google.mr-IN-Standard-A'] }
const BYE = {
  en: { coming: 'Thank you.', cannot: 'All right. The office will be told. Thank you.', silent: 'No answer received. Goodbye.' },
  hi: { coming: 'ठीक है। धन्यवाद।', cannot: 'ठीक है, ऑफिस को बता देंगे। धन्यवाद।', silent: 'कोई जवाब नहीं मिला। धन्यवाद।' },
  mr: { coming: 'ठीक आहे. धन्यवाद.', cannot: 'ठीक आहे, ऑफिसला कळवू. धन्यवाद.', silent: 'उत्तर मिळाले नाही. धन्यवाद.' },
}
const MAX_BODY = 200_000
/** Past this, a call Twilio never reported on is given up, so it can be tried again. */
const LOST = 5 * 60_000

export function checkCallsConfig({ accountSid, authToken, from, phones }) {
  if (!/^AC[0-9a-f]{32}$/.test(accountSid ?? '')) throw new Error('Set accountSid from the Twilio Console')
  if (!/^[0-9a-f]{32}$/.test(authToken ?? '')) throw new Error('Set authToken from the Twilio Console')
  if (!/^\+[1-9]\d{6,14}$/.test(from ?? '')) throw new Error('Set from to the Twilio number that makes the calls')
  const list = Object.entries(phones ?? {})
  if (!list.length || !list.every(([id, p]) => /^\d+$/.test(id) && /^\+[1-9]\d{6,14}$/.test(p))) {
    throw new Error('Set phones to worker numbers and their phone, such as { "1": "+91..." }')
  }
  if (list.length > 5) throw new Error('The free trial can call 5 verified numbers at most')
}

async function read(req) {
  const parts = []
  let size = 0
  for await (const part of req) {
    if ((size += part.length) > MAX_BODY) throw new Error('Too big')
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}

export function createCaller({ accountSid, authToken, from, phones, publicUrl, request = fetch, now = Date.now, log = (msg) => process.stdout.write(msg + '\n') }) {
  /** One per worker, and the same entry again by the secret in its web address. */
  const calls = new Map(), secrets = new Map()
  const open = (c) => c?.answer === 'calling' && now() - c.at < LOST

  async function ring(person, lang) {
    const secret = randomBytes(24).toString('hex'), call = { ...person, lang, answer: 'calling', at: now() }
    calls.set(person.id, call)
    secrets.set(secret, call)
    try {
      const res = await request(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`, {
        method: 'POST', signal: AbortSignal.timeout(15_000),
        headers: { authorization: 'Basic ' + Buffer.from(accountSid + ':' + authToken).toString('base64') },
        body: new URLSearchParams({ To: phones[person.id], From: from, Url: `${publicUrl}/${secret}/say`, StatusCallback: `${publicUrl}/${secret}/end` }),
      })
      if (!res.ok) throw new Error('Twilio refused the call, code ' + ((await res.json().catch(() => null))?.code ?? res.status))
      log('Call started')
    } catch (e) {
      call.answer = 'missed'
      log(e.message)
    }
  }

  const status = () => ({ phones: Object.keys(phones).map(Number), calls: Object.fromEntries([...calls].map(([id, c]) => [id, { answer: c.answer === 'calling' && !open(c) ? 'missed' : c.answer, told: c.told }])) })

  /**
   * For the app on this laptop. Any web page could try this address, so it answers only the app's own origin,
   * and it can only ring the numbers in the private settings.
   */
  async function api(req, res) {
    const origin = req.headers.origin ?? ''
    const end = (code, body) => res.writeHead(code, {
      'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin', 'access-control-allow-origin': origin,
      'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST',
    }).end(body && JSON.stringify(body))
    if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin) || req.headers.host !== '127.0.0.1:' + API_PORT) return res.writeHead(403).end()
    if (req.url !== '/calls') return end(404)
    if (req.method === 'OPTIONS') return end(204)
    if (req.method === 'GET') return end(200, status())
    if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json') return end(405)
    let body
    try { body = JSON.parse(await read(req)) } catch { return end(400) }
    const people = body?.people
    if (!Object.hasOwn(VOICE, body?.lang) || !Array.isArray(people) || !people.every((p) => Number.isInteger(p?.id)
      && typeof p.text === 'string' && p.text.length > 0 && p.text.length <= 600 && typeof p.told === 'string' && p.told.length <= 200)) return end(400)
    // Two taps, or two open windows, must not ring anyone twice.
    const due = people.filter((p, i) => Object.hasOwn(phones, p.id) && !open(calls.get(p.id)) && people.findIndex((q) => q.id === p.id) === i)
    await Promise.all(due.map(({ id, text, told }) => ring({ id, text, told }, body.lang)))
    return end(200, status())
  }

  /** The only part on the internet. The address of each call holds a secret that only Twilio is given. */
  async function hook(req, res) {
    const [, secret, step] = req.url.split('?')[0].split('/'), call = secrets.get(secret)
    if (!call || req.method !== 'POST') return res.writeHead(404).end()
    let form
    try { form = new URLSearchParams(await read(req)) } catch { return res.writeHead(413).end() }
    const [language, voice] = VOICE[call.lang]
    const say = (text) => `<Say language="${language}" voice="${voice}">${xmlEscape(text)}</Say>`
    const xml = (body) => res.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' }).end(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`)
    // Twilio's trial sends these through its own server, so the address has to be a full one.
    const ask = `<Gather numDigits="1" timeout="6" action="${publicUrl}/${secret}/answer" method="POST">${say(call.text)}</Gather>`
    if (step === 'say') return xml(ask + ask + say(BYE[call.lang].silent))
    if (step === 'answer') {
      const answer = { 1: 'coming', 2: 'cannot' }[form.get('Digits')]
      if (!answer) return xml(ask + say(BYE[call.lang].silent))
      call.answer = answer
      log('Answer received: ' + answer)
      return xml(say(BYE[call.lang][answer]))
    }
    if (step === 'end') {
      if (call.answer === 'calling') call.answer = form.get('CallStatus') === 'completed' ? 'silent' : 'missed'
      log('Call ended: ' + call.answer)
      return res.writeHead(204).end()
    }
    return res.writeHead(404).end()
  }
  return { api, hook }
}
