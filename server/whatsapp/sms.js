import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { checkContacts } from './bot.js'

// Talks to github.com/capcom6/android-sms-gateway, an app that lets an Android phone send and receive texts for us.
const CLOUD = 'https://api.sms-gate.app/3rdparty/v1'
const CABLE = /^http:\/\/127\.0\.0\.1:\d+$/
const LAN = /^http:\/\/(10|192\.168|172\.(1[6-9]|2\d|3[01]))\.[\d.]+(:\d+)?$/
const filled = value => typeof value === 'string' && !!value.trim()

export function checkSmsConfig(config, { demo = false } = {}) {
  const { gateway = CLOUD, username, gatewayPassword, signingKey, webhookUrl } = config
  if (![username, gatewayPassword, signingKey].every(filled)) throw new Error('Set the username, password and signing key shown in the SMS Gateway app')
  if (gateway !== CLOUD && !CABLE.test(gateway) && !LAN.test(gateway)) throw new Error('gateway must be ' + CLOUD + ' or the phone\'s address on this Wi-Fi, such as http://192.168.1.5:8080')
  // Over a USB cable the phone reaches this laptop as 127.0.0.1, so nothing leaves the two.
  if (!/^https:\/\/[^/?#]+\/sms$/.test(webhookUrl) && !(CABLE.test(gateway) && webhookUrl === 'http://127.0.0.1:8788/sms'))
    throw new Error('webhookUrl must be an HTTPS URL ending in /sms, or http://127.0.0.1:8788/sms over a cable')
  checkContacts(config, { demo })
}

/** Each part is billed as one text. One character outside the basic set more than halves what a part holds, so English avoids them. */
export function smsText(text) {
  const plain = text.replaceAll(' · ', ' - ').replaceAll('→', 'to').replaceAll('…', '...')
  const ascii = /^[\x20-\x7e\n]*$/.test(plain)
  const max = 4 * (ascii ? 153 : 67)
  const out = ascii ? plain : text
  return out.length > max ? out.slice(0, max - 3).trimEnd() + '...' : out
}

async function post({ gateway = CLOUD, username, gatewayPassword }, path, body, request) {
  const result = await request(gateway + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { Authorization: 'Basic ' + Buffer.from(username + ':' + gatewayPassword).toString('base64'), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!result.ok) throw new Error('SMS gateway refused (HTTP ' + result.status + ')')
}

/** Replies only to the number that wrote. The phone gives up after 5 minutes, so an old answer never arrives late. */
export const smsSender = (config, request = fetch) => (msg, text) =>
  post(config, '/messages', { textMessage: { text: smsText(text) }, phoneNumbers: ['+' + msg.from], ttl: 300 }, request)

/** Tells the phone where to pass on incoming texts. The same id replaces the previous address. */
export const connectPhone = (config, request = fetch) =>
  post(config, '/webhooks', { id: 'nirmaan-sms', url: config.webhookUrl, event: 'sms:received' }, request)

export function createSmsWebhook({ signingKey, onMessage }) {
  if (!signingKey) throw new Error('Missing SMS signing key')
  return async (req, res) => {
    const end = code => res.writeHead(code, { 'cache-control': 'no-store' }).end()
    if (req.url !== '/sms') return end(404)
    if (req.method !== 'POST') return end(405)
    const sig = req.headers['x-signature'], sentAt = req.headers['x-timestamp']
    if (!/^[a-f0-9]{64}$/i.test(sig) || !/^\d{10}$/.test(sentAt)) return end(403)
    try {
      const parts = []
      let size = 0
      for await (const chunk of req) {
        if ((size += chunk.length) > 100_000) return end(413)
        parts.push(chunk)
      }
      const bytes = Buffer.concat(parts)
      const mac = createHmac('sha256', signingKey).update(bytes).update(sentAt).digest()
      if (!timingSafeEqual(Buffer.from(sig, 'hex'), mac) || Math.abs(Date.now() - sentAt * 1000) > 300_000) return end(403)
      let event
      try { event = JSON.parse(bytes.toString()) } catch { return end(400) }
      // The phone drops the connection after 5 seconds and tries again, so answer before doing the work.
      end(200)
      const { sender, message, receivedAt } = event?.payload ?? {}
      const at = Date.parse(receivedAt), age = Date.now() - at
      if (event?.event !== 'sms:received' || !/^\+[1-9]\d{6,14}$/.test(sender) || !filled(message) || !(age > -60_000 && age < 300_000)) return
      await onMessage({
        from: sender.slice(1), timestamp: String(Math.floor(at / 1000)), type: 'text', text: { body: message },
        id: 'sms-' + createHash('sha256').update(JSON.stringify([sender, receivedAt, message])).digest('hex'),
      })
    } catch {
      // Never log texts or phone numbers. This SIM may also receive private messages.
      console.error('SMS webhook failed')
      if (!res.headersSent) end(503)
    }
  }
}
