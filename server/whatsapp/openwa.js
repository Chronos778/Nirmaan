import { createHmac, timingSafeEqual } from 'node:crypto'
import { checkContacts } from './bot.js'

// Talks to github.com/rmyndharis/OpenWA, an unofficial gateway on this laptop that is linked to a WhatsApp account like WhatsApp Web.
const API = 'http://127.0.0.1:2785/api'
export const PORT = 8790
export const LOCAL = 'http://127.0.0.1:' + PORT
const filled = value => typeof value === 'string' && !!value.trim()

export function checkOpenwaConfig(config, { demo = false } = {}) {
  if (![config.apiKey, config.secret].every(key => filled(key) && key.length >= 32)) throw new Error('apiKey and secret must have at least 32 characters. Run --init for new ones')
  if (config.spareNumber !== true) throw new Error('WhatsApp can ban a number for using an unofficial gateway. Use a spare one and set spareNumber to true')
  checkContacts(config, { demo })
}

export function connectOpenwa({ apiKey, secret }, request = fetch) {
  let id
  async function api(method, path, body) {
    const result = await request(API + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(60_000),
      headers: { 'X-API-Key': apiKey, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
    })
    if (!result.ok) throw new Error('OpenWA refused (HTTP ' + result.status + ')')
    return result.status === 204 ? undefined : result.json()
  }
  const session = async () => (await api('GET', '/sessions?name=nirmaan'))[0]
  return {
    async start() {
      const found = await session() ?? await api('POST', '/sessions', { name: 'nirmaan' })
      id = found.id
      const url = LOCAL + '/openwa'
      for (const hook of await api('GET', `/sessions/${id}/webhooks`)) if (hook.url === url) await api('DELETE', `/sessions/${id}/webhooks/${hook.id}`)
      await api('POST', `/sessions/${id}/webhooks`, { url, events: ['message.received'], secret })
      if (['created', 'disconnected', 'failed'].includes(found.status)) await api('POST', `/sessions/${id}/start`)
    },
    status: async () => (await session()).status,
    qr: async () => (await api('GET', `/sessions/${id}/qr`)).qrCode,
    /** Replies only to the number that wrote. */
    send: (msg, text) => api('POST', `/sessions/${id}/messages/send-text`, { chatId: msg.from + '@c.us', text }),
  }
}

const page = (body, refresh) => `<!doctype html><meta charset="utf-8"><title>Link WhatsApp</title>${refresh ? '<meta http-equiv="refresh" content="5">' : ''}
<body style="font:18px system-ui;text-align:center;padding:40px 20px">${body}</body>`

/** Listens on this laptop only. Never expose this port: the page can link a phone to the bot. */
export function createOpenwaServer({ secret, onMessage, gateway }) {
  if (!secret) throw new Error('Missing OpenWA secret')
  return async (req, res) => {
    const end = (code, body = '') => res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(body)
    try {
      if (req.method === 'GET' && req.url === '/link') {
        const status = await gateway.status()
        if (status === 'ready') return end(200, page('<h1>WhatsApp is linked</h1><p>You can close this page.</p>'))
        if (status !== 'qr_ready') return end(200, page(`<h1>Getting ready…</h1><p>${status.replaceAll('_', ' ')}</p>`, true))
        return end(200, page(`<h1>Link the spare WhatsApp number</h1><p>On that phone: WhatsApp → Linked devices → Link a device</p><img alt="QR code" width="320" src="${await gateway.qr()}">`, true))
      }
      if (req.url !== '/openwa') return end(404)
      if (req.method !== 'POST') return end(405)
      const sig = req.headers['x-openwa-signature']
      if (!/^sha256=[a-f0-9]{64}$/.test(sig)) return end(403)
      const parts = []
      let size = 0
      for await (const chunk of req) {
        // Pictures arrive inside the message, so this is larger than for the other gateways.
        if ((size += chunk.length) > 30_000_000) return end(413)
        parts.push(chunk)
      }
      const bytes = Buffer.concat(parts)
      if (!timingSafeEqual(Buffer.from(sig.slice(7), 'hex'), createHmac('sha256', secret).update(bytes).digest())) return end(403)
      const { event, data } = JSON.parse(bytes.toString())
      end(200)
      if (event !== 'message.received' || data?.type !== 'text' || data.fromMe || data.isGroup || data.isStatusBroadcast
        || !filled(data.id) || !filled(data.body)) return
      // WhatsApp may hide the number behind a private id. OpenWA looks it up, and says null if it can't.
      const from = data.isLidSender ? data.senderPhone : /^(\d+)@c\.us$/.exec(data.from)?.[1]
      const age = Date.now() - data.timestamp * 1000
      if (!/^[1-9]\d{6,14}$/.test(from) || !(age > -60_000 && age < 300_000)) return
      await onMessage({ from, id: data.id, timestamp: String(data.timestamp), type: 'text', text: { body: data.body } })
    } catch {
      // Never log messages or phone numbers. The account may also have private chats.
      console.error('OpenWA request failed')
      if (!res.headersSent) end(503)
    }
  }
}
