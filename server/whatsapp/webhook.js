import { createHmac, timingSafeEqual } from 'node:crypto'

const list = (value) => Array.isArray(value) ? value : []
const equal = (a, b) => a.length === b.length && timingSafeEqual(a, b)

// Only this listener goes through the tunnel. Never proxy the dashboard or changes API.
export function createWebhook({ verifyToken, appSecret, phoneId, onMessage, onStatus }) {
  if (!verifyToken || !appSecret || !phoneId) throw new Error('Missing webhook configuration')
  return async (req, res) => {
    const end = (code, body = '') => res.writeHead(code, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end(body)
    if (req.url.split('?')[0] !== '/webhook') return end(404)
    if (req.method === 'GET') {
      const query = new URL(req.url, 'http://localhost').searchParams
      const token = Buffer.from(query.get('hub.verify_token') ?? '')
      const challenge = query.get('hub.challenge')
      if (query.get('hub.mode') !== 'subscribe' || !challenge || !equal(token, Buffer.from(verifyToken))) return end(403)
      return end(200, challenge)
    }
    if (req.method !== 'POST') return end(405)
    const sig = req.headers['x-hub-signature-256']
    if (!/^sha256=[a-f0-9]{64}$/i.test(sig)) return end(403)

    try {
      const parts = []
      let size = 0
      for await (const chunk of req) {
        if ((size += chunk.length) > 1_000_000) return end(413)
        parts.push(chunk)
      }
      const bytes = Buffer.concat(parts)
      const mac = createHmac('sha256', appSecret).update(bytes).digest()
      if (!equal(Buffer.from(sig.slice(7), 'hex'), mac)) return end(403)
      let payload
      try { payload = JSON.parse(bytes.toString()) } catch { return end(400) }
      if (payload?.object !== 'whatsapp_business_account') return end(200)
      for (const entry of list(payload.entry)) for (const change of list(entry?.changes)) {
        const value = change?.value
        if (change?.field !== 'messages' || value?.metadata?.phone_number_id !== phoneId) continue
        if (onStatus) for (const st of list(value.statuses)) {
          if (typeof st?.status === 'string') await onStatus(st)
        }
        for (const msg of list(value.messages)) {
          if (msg?.type !== 'text' || msg.group_id || typeof msg.text?.body !== 'string' || !msg.text.body.trim()
            || typeof msg.id !== 'string' || !msg.id || typeof msg.from !== 'string'
            || typeof msg.timestamp !== 'string' || !/^\d{10}$/.test(msg.timestamp)) continue
          // A delayed webhook must never change a later shift or reopen the reply window.
          const age = Date.now() - Number(msg.timestamp) * 1000
          if (age < -60_000 || age > 300_000) continue
          await onMessage(msg)
        }
      }
      end(200)
    } catch {
      // Meta may retry a failed webhook. Never log message content or request headers.
      console.error('WhatsApp webhook failed')
      end(503)
    }
  }
}
