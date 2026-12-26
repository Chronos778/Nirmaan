import { createHmac, timingSafeEqual } from 'node:crypto'

const TWILIO_MAX_BODY = 100_000
const TWILIO_MAX_REPLY = 1600

const equal = (a, b) => a.length === b.length && timingSafeEqual(a, b)

export function normalizePhone(value) {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/^whatsapp:/i, '').replace(/^\+/, '')
}

export function xmlEscape(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

/** Computes Twilio's HMAC-SHA1 request signature over URL + sorted POST parameters. */
export function twilioSignature(authToken, webhookUrl, params) {
  const keys = [...new Set(params.keys())].sort()
  let data = webhookUrl
  for (const key of keys) {
    for (const value of params.getAll(key)) data += key + value
  }
  return createHmac('sha1', authToken).update(data, 'utf8').digest('base64')
}

export function twimlReply(text) {
  if (typeof text !== 'string' || !text.trim()) return '<?xml version="1.0" encoding="UTF-8"?><Response/>'
  const body = text.length > TWILIO_MAX_REPLY ? text.slice(0, TWILIO_MAX_REPLY - 1).trimEnd() + '…' : text
  return `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${xmlEscape(body)}</Message></Response>`
}

export function checkTwilioConfig(config, { demo = false } = {}) {
  const { authToken, webhookUrl, sandboxNumber, contacts, noPaymentMethod, email, password } = config
  const filled = value => typeof value === 'string' && !!value.trim()
  if (!filled(authToken)) throw new Error('Set the Twilio Auth Token in the config')
  let parsed
  try { parsed = new URL(webhookUrl) } catch { throw new Error('Set a valid HTTPS webhookUrl in the config') }
  if (parsed.protocol !== 'https:' || parsed.pathname !== '/webhook' || parsed.search || parsed.hash) {
    throw new Error('webhookUrl must be an HTTPS URL ending in /webhook with no query string')
  }
  if (sandboxNumber && !/^[1-9]\d{6,14}$/.test(normalizePhone(sandboxNumber))) {
    throw new Error('sandboxNumber must be a valid phone number with country code')
  }
  if (noPaymentMethod !== true) throw new Error('Use a free Twilio trial sandbox with no payment method and confirm it in the config')
  if (!demo && (!filled(email) || !filled(password))) throw new Error('Set the email and password of the bot\'s own Nirmaan account')
  if (!contacts || !Object.keys(contacts).length) throw new Error('Add at least one allowed contact')
  for (const [from, contact] of Object.entries(contacts)) {
    if (!/^[1-9]\d{6,14}$/.test(from) || !filled(contact?.name) || contact.name.length > 40
      || ![contact.site].flat().length || ![contact.site].flat().every(filled) || !['en', 'hi', 'mr'].includes(contact.lang)) {
      throw new Error('Each contact needs a number with country code, name, site ID and lang (en, hi or mr)')
    }
  }
}

/**
 * Only this listener goes through the tunnel. Replies synchronously with TwiML,
 * so the bot can never initiate an outbound message or use a paid template.
 */
export function createTwilioWebhook({ authToken, webhookUrl, sandboxNumber, onMessage, takeReply }) {
  if (!authToken || !webhookUrl || typeof onMessage !== 'function' || typeof takeReply !== 'function') {
    throw new Error('Missing Twilio webhook configuration')
  }
  const expectedTo = sandboxNumber ? normalizePhone(sandboxNumber) : ''
  return async (req, res) => {
    const end = (code, body = '', type = 'text/plain; charset=utf-8') =>
      res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }).end(body)
    if (req.url.split('?')[0] !== '/webhook') return end(404)
    if (req.method !== 'POST') return end(405)
    const sig = req.headers['x-twilio-signature']
    if (typeof sig !== 'string' || !sig) return end(403)
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase()
    if (!contentType.startsWith('application/x-www-form-urlencoded')) return end(415)

    try {
      const parts = []
      let size = 0
      for await (const chunk of req) {
        if ((size += chunk.length) > TWILIO_MAX_BODY) return end(413)
        parts.push(chunk)
      }
      const params = new URLSearchParams(Buffer.concat(parts).toString('utf8'))
      const expected = Buffer.from(twilioSignature(authToken, webhookUrl, params), 'utf8')
      if (!equal(Buffer.from(sig, 'utf8'), expected)) return end(403)

      const to = normalizePhone(params.get('To') ?? '')
      if (expectedTo && to !== expectedTo) return end(200, twimlReply(''), 'text/xml; charset=utf-8')
      const from = normalizePhone(params.get('From') ?? '')
      const id = (params.get('MessageSid') ?? params.get('SmsMessageSid') ?? '').trim()
      const body = params.get('Body') ?? ''
      const numMedia = Number(params.get('NumMedia') ?? '0')
      if (!/^[1-9]\d{6,14}$/.test(from) || !id || !body.trim() || (Number.isFinite(numMedia) && numMedia > 0)) {
        return end(200, twimlReply(''), 'text/xml; charset=utf-8')
      }

      const msg = { from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body } }
      await onMessage(msg)
      return end(200, twimlReply(takeReply(id)), 'text/xml; charset=utf-8')
    } catch {
      // Never log message content, phone numbers or request headers.
      console.error('Twilio WhatsApp webhook failed')
      return end(503)
    }
  }
}
