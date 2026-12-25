import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { changesApi } from './changes.js'

let folder, file, servers
const start = async () => {
  const server = createServer(changesApi(file))
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  servers.push(server)
  return `http://127.0.0.1:${server.address().port}`
}
const send = (url, body, type = 'application/json') => fetch(url, { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const change = (id, label = 'x') => ({ id, by: 'Test', at: 1, label })
const ids = async (reply) => (await reply.json()).list.map((a) => a.id)

/** Reads lists off the live line as they arrive. */
async function listen(url) {
  const stop = new AbortController()
  const reader = (await fetch(url, { signal: stop.signal })).body.pipeThrough(new TextDecoderStream()).getReader()
  let text = ''
  return {
    stop: () => stop.abort(),
    async next() {
      for (;;) {
        const end = text.indexOf('\n\n')
        if (end >= 0) {
          const block = text.slice(0, end)
          text = text.slice(end + 2)
          const data = block.split('\n').find((l) => l.startsWith('data: {'))
          if (data) return JSON.parse(data.slice(6))
          continue
        }
        text += (await reader.read()).value
      }
    },
  }
}

beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'nirmaan-')); file = join(folder, 'changes.json'); servers = [] })
afterEach(() => { for (const s of servers) { s.closeAllConnections(); s.close() } rmSync(folder, { recursive: true, force: true }) })

test('a change from one phone reaches another at once, and a new phone gets the whole list', async () => {
  const url = await start()
  const office = await listen(url)
  expect((await office.next()).list).toEqual([])
  await send(url, { add: [change('a', 'सफाळे ₹500')] })
  const got = await office.next()
  expect(got.list.map((a) => a.label)).toEqual(['सफाळे ₹500'])
  await send(url, { add: [change('b')], remove: ['a'] })
  const later = await office.next()
  expect(later.list.map((a) => a.id)).toEqual(['b'])
  expect(later.version).toBeGreaterThan(got.version)
  const phone = await listen(url)
  expect((await phone.next()).list.map((a) => a.id)).toEqual(['b'])
  office.stop(); phone.stop()
})

test('sending twice is harmless, and an undone change stays undone', async () => {
  const url = await start()
  await send(url, { add: [change('a')] })
  expect(await ids(await send(url, { add: [change('a', 'different')] }))).toEqual(['a'])
  expect(JSON.parse(readFileSync(file, 'utf8')).list[0].label).toBe('x')
  expect(await ids(await send(url, { remove: ['a'] }))).toEqual([])
  expect(await ids(await send(url, { add: [change('a')] }))).toEqual([])
  // Undone before it was ever sent.
  expect(await ids(await send(url, { remove: ['c'] }))).toEqual([])
  expect(await ids(await send(url, { add: [change('c')] }))).toEqual([])
})

test('many phones at once lose nothing, and a restart keeps the list', async () => {
  const url = await start()
  await Promise.all(Array.from({ length: 40 }, (_, i) => send(url, { add: [change(`p${i}`)] })))
  const again = await start()
  expect(await ids(await send(again, { add: [] }))).toHaveLength(40)
})

test('refuses what is not a change, and pages on other sites', async () => {
  const url = await start()
  expect((await send(url, { add: [change('a')] }, 'text/plain')).status).toBe(415)
  expect((await send(url, 'nonsense')).status).toBe(400)
  expect((await send(url, 'null')).status).toBe(200)
  expect((await send(url, { add: [{ label: 'no id' }] })).status).toBe(400)
  expect((await send(url, { add: 'a' })).status).toBe(400)
  expect((await send(url, { add: [change('a', 'x'.repeat(1_100_000))] })).status).toBe(413)
  expect((await fetch(url, { method: 'DELETE' })).status).toBe(405)
  expect(await ids(await send(url, {}))).toEqual([])
})

test('a list that is there but unreadable is never overwritten', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  writeFileSync(file, '{"version": 5, "list": [')
  const url = await start()
  expect((await send(url, { add: [change('a')] })).status).toBe(500)
  expect(readFileSync(file, 'utf8')).toBe('{"version": 5, "list": [')
  quiet.mockRestore()
})

test('imported records reach every screen, survive later changes and a restart, and can be taken back', async () => {
  const url = await start(), office = await listen(url)
  expect((await office.next()).data).toBe('')
  await send(url, { add: [change('a')] }); await office.next()
  const records = { sites: [{ id: 'S-01' }], workers: [], cash: { bank: 1, coming: [] } }
  const { data: id } = await (await send(`${url}/data`, { records })).json()
  expect(id).not.toBe('')
  expect(await office.next()).toMatchObject({ data: id, list: [{ id: 'a' }] })
  await send(url, { add: [change('b')] })
  expect(await (await fetch(`${await start()}/data`)).json()).toEqual({ id, records })
  for (const bad of [{}, { records: { sites: 1 } }, { records: 'x' }]) expect((await send(`${url}/data`, bad)).status).toBe(400)
  expect((await (await send(`${url}/data`, { records: null })).json()).data).toBe('')
  expect(await (await fetch(`${url}/data`)).json()).toBeNull()
})
