import { readFileSync, renameSync, watchFile, writeFileSync } from 'node:fs'

/*
 * One list of today's changes for every phone and the office. It lives in one file, read fresh each time, so a restart
 * loses nothing and two servers started on the same laptop still agree.
 * A phone sends again when a reply gets lost, so adding or removing the same change twice does nothing.
 * Imported records are kept beside the list. Every message names them, and a screen on other records fetches them from /data.
 */
const MAX_BODY = 1_000_000

const isChange = (a) => !!a && typeof a.id === 'string' && a.id.length <= 60 && typeof a.by === 'string' && a.by.length <= 60 && typeof a.at === 'number'
const isId = (id) => typeof id === 'string' && id.length <= 60
const refuse = (status, why) => Object.assign(new Error(why), { status })

export function changesApi(file) {
  const started = Date.now()
  const screens = new Set()
  let told = 0, timer

  const read = () => {
    try { return JSON.parse(readFileSync(file, 'utf8')) } catch (e) {
      if (e.code === 'ENOENT') return { version: started, list: [], gone: [] }
      throw e // Never start over on top of a file that is there but can't be read.
    }
  }
  const message = ({ version, list, data }) => JSON.stringify({ version, list, data: data?.id ?? '' })
  const tell = () => {
    if (!screens.size) return
    const saved = read()
    if (saved.version === told) return
    told = saved.version
    for (const s of screens) s.write(`data: ${message(saved)}\n\n`)
  }

  function listen(res) {
    tell() // Anyone already listening hears about a newer list first, so `told` is true for all of them.
    const now = read()
    told = now.version
    if (!timer) {
      // A phone that hears nothing for a while knows its view may be old.
      timer = setInterval(() => { for (const s of screens) s.write('event: ping\ndata: 1\n\n') }, 10_000)
      timer.unref()
      watchFile(file, { interval: 1000, persistent: false }, () => { try { tell() } catch (e) { console.error(`Can't read ${file}:`, e.message) } })
    }
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' })
    res.write(`retry: 2000\ndata: ${message(now)}\n\n`)
    screens.add(res)
    res.on('close', () => screens.delete(res))
  }

  function save(next) {
    // Written beside the old file and swapped in, so a power cut can't leave half a list.
    writeFileSync(`${file}.tmp`, JSON.stringify(next))
    renameSync(`${file}.tmp`, file)
    tell()
    return next
  }

  async function body(req) {
    // A page on another site can post plain text here without asking the browser first, but not JSON.
    if (!req.headers['content-type']?.startsWith('application/json')) throw refuse(415, 'Send JSON')
    req.setEncoding('utf8')
    let text = ''
    for await (const part of req) if ((text += part).length > MAX_BODY) throw refuse(413, 'Too big')
    try { return JSON.parse(text) } catch { throw refuse(400, 'Not JSON') }
  }

  /** Sets the records every screen uses, or goes back to the sample when there are none. */
  async function receiveData(req) {
    const records = (await body(req))?.records
    if (records !== null && ![records?.sites, records?.workers, records?.cash?.coming].every(Array.isArray)) throw refuse(400, 'Not records')
    const saved = read(), version = Math.max(Date.now(), saved.version + 1)
    return save({ ...saved, version, data: records && { id: String(version), records } })
  }

  async function receive(req) {
    const sent = await body(req)
    const { add = [], remove = [] } = sent ?? {}
    if (!Array.isArray(add) || !add.every(isChange) || !Array.isArray(remove) || !remove.every(isId)) throw refuse(400, 'Not a change')

    const saved = read()
    const gone = new Set([...saved.gone, ...remove])
    const list = saved.list.filter((a) => !gone.has(a.id))
    for (const a of add) if (!gone.has(a.id) && !list.some((x) => x.id === a.id)) list.push(a)
    if (list.length === saved.list.length && gone.size === saved.gone.length) return saved
    return save({ ...saved, version: Math.max(Date.now(), saved.version + 1), list, gone: [...gone] })
  }

  return async (req, res) => {
    try {
      const data = req.url === '/data'
      if (req.method === 'GET' && data) return void res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(read().data ?? null))
      if (req.method === 'GET') return listen(res)
      if (req.method !== 'POST') throw refuse(405, 'Use GET or POST')
      const reply = message(await (data ? receiveData : receive)(req))
      res.writeHead(200, { 'content-type': 'application/json' }).end(reply)
    } catch (e) {
      if (!e.status) console.error('Shared changes:', e.message)
      res.writeHead(e.status ?? 500, { 'content-type': 'text/plain' }).end(e.status ? e.message : 'Not saved')
    }
  }
}
