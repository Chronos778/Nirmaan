import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

const filled = value => typeof value === 'string' && !!value.trim()
const digest = s => createHash('sha256').update(s).digest('hex')
// Write operator status lines directly to stdout.
const log = (msg) => process.stdout.write(msg + '\n')

// Count attempts before calling Meta, even on ambiguous network failures. A rolling
// 32 days is intentionally stricter than a billing month in any account timezone.
export function openBudget(path, limit = 1000) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error('Invalid reply limit')
  const db = new DatabaseSync(path)
  db.exec('CREATE TABLE IF NOT EXISTS replies (key TEXT PRIMARY KEY, at INTEGER NOT NULL)')
  const prune = db.prepare('DELETE FROM replies WHERE at < ?')
  const reserve = db.prepare('INSERT OR IGNORE INTO replies SELECT ?, ? WHERE (SELECT count(*) FROM replies) < ?')
  return {
    claim(key, now) {
      prune.run(now - 32 * 86_400_000)
      return reserve.run(key, now, limit).changes === 1
    },
    close: () => db.close(),
  }
}

export function checkConfig(config, { demo = false } = {}) {
  const { verifyToken, appSecret, accessToken, phoneId, noPaymentMethod } = config
  if (![verifyToken, appSecret, accessToken, phoneId].every(filled) || !/^\d+$/.test(phoneId))
    throw new Error('Set the Meta app secret, access token, verify token and numeric phone ID')
  if (noPaymentMethod !== true) throw new Error('Use a dedicated number with no payment method and confirm it in the config')
  checkContacts(config, { demo })
}

export function checkContacts({ contacts, email, password }, { demo = false } = {}) {
  if (!demo && (!filled(email) || !filled(password))) throw new Error('Set the email and password of the bot\'s own Nirmaan account')
  if (!contacts || !Object.keys(contacts).length) throw new Error('Add at least one allowed contact')
  for (const [from, contact] of Object.entries(contacts)) {
    if (!/^[1-9]\d{6,14}$/.test(from) || !filled(contact?.name) || contact.name.length > 40
      || ![contact.site].flat().length || ![contact.site].flat().every(filled) || !['en', 'hi', 'mr'].includes(contact.lang)) {
      throw new Error('Each contact needs a number with country code, name, site ID and lang (en, hi or mr)')
    }
  }
}

// There is deliberately no template, scheduler, arbitrary recipient or broadcast API.
export function textSender({ phoneId, accessToken }, request = fetch) {
  return async (msg, text) => {
    const result = await request('https://graph.facebook.com/v27.0/' + phoneId + '/messages', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6500),
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: msg.from, type: 'text', text: { preview_url: false, body: text },
      }),
    })
    if (!result.ok) {
      let code = ''
      try {
        const err = (await result.json())?.error
        if (err?.code) code = ' code ' + err.code + (err.error_subcode ? '/' + err.error_subcode : '')
      } catch {}
      throw new Error('Meta refused reply (HTTP ' + result.status + code + ')')
    }
    log('Meta accepted reply (HTTP ' + result.status + ')')
  }
}

export function createBot({ app, contacts, budget, send }) {
  // Nothing in a confirmation survives restart. A new message supersedes the
  // previous proposal, and two simultaneous replies must never confirm it twice.
  const pending = new Map()
  let queue = Promise.resolve()
  async function handle(msg) {
    const access = contacts[msg.from]
    const key = digest(msg.id)
    const fresh = () => Date.now() - Number(msg.timestamp) * 1000 < 300_000
    if (!fresh() || !budget.claim(key, Date.now())) return
    log('Processing allowed inbound WhatsApp text message')
    const before = pending.get(msg.from)
    pending.delete(msg.from)
    const t = app.botWords(access.lang)
    let answer
    try {
      const { state, version, reply } = await app.snapshot()
      if (!fresh()) return
      const result = reply(state, access, msg.text.body, version, before)
      answer = result.text
      if (result.pending) pending.set(msg.from, result.pending)
      if (result.save) {
        const saved = await app.save(result.save, 'wa-' + key.slice(0, 40), access.name)
        if (!saved) answer = t.expired
      }
    } catch {
      console.error('WhatsApp could not read or confirm the Nirmaan records')
      answer = t.offline
    }
    if (!fresh()) return
    try { await send(msg, answer) } catch (e) {
      // Do not retry a send of uncertain delivery or repeat a saved update.
      const reason = typeof e?.message === 'string' && /^(Meta|SMS gateway|OpenWA) refused/.test(e.message) ? e.message : (e?.name || 'Error')
      console.error('WhatsApp reply failed (' + reason + '). Check the credentials, network and free allowance.')
    }
  }
  return msg => {
    if (!Object.hasOwn(contacts, msg.from)) return
    const work = queue.then(() => handle(msg))
    queue = work.catch(() => {})
    return work
  }
}
