import { useSyncExternalStore } from 'react'
import { clearCustomDataset, DATASET_ID, saveCustomDataset, SITES, type Dataset, type SiteId } from './data'
import { validateScenarioJson } from './dataio'
import type { Action, Entry } from './ops'
import { settle } from './settle'

export type Role = 'owner' | 'manager' | 'supervisor'

/*
 * Today's changes, shared by every phone and the office through server/changes.js. A change shows here at once and waits
 * in the outbox until the server has it, so a site with no signal can keep working and nothing is lost on a reload.
 */
const KEY = 'nirmaanops-shared-2026-12-26'
const PATH = '/api/changes'
const WHO = `nirmaanops-who${location.hash}`
const ROLE_KEY = `nirmaan-role${location.hash}`
const ROLE_SITE_KEY = `nirmaan-role-site${location.hash}`
const PIN_KEY = 'nirmaan-owner-pin'
const SOMEONE = location.hash === '#office' ? 'Office' : 'Phone'
const DEFAULT_PIN = '1234'

interface Box { version: number; list: Entry[]; add: Entry[]; remove: string[] }
const EMPTY: Box = { version: 0, list: [], add: [], remove: [] }
const get = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const put = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* private window: keep going in memory */ } }
function read(): Box {
  try { return { ...EMPTY, ...JSON.parse(get(KEY) ?? '{}') } } catch { return EMPTY }
}

export interface Shared {
  state: Entry[]
  /** The change to announce for a few seconds, made here or by someone else. */
  news: Entry | null
  /** The news was made on this screen, so it can be undone from the message. */
  mine: boolean
  /** Whether the server is answering. Null until the first try is over. */
  live: boolean | null
  /** Changes made here that the server doesn't have yet. */
  waiting: number
  who: string
  role: Role
  /** Assigned site when role is 'supervisor'. */
  roleSite: SiteId
}

const readRole = (): Role => {
  const v = get(ROLE_KEY)
  return v === 'manager' || v === 'supervisor' || v === 'owner' ? v : 'owner'
}
const readRoleSite = (): SiteId => {
  const v = get(ROLE_SITE_KEY)
  return v && SITES.some((s) => s.id === v) ? v : (SITES[0]?.id ?? 'virar')
}

let box = read()
let live: boolean | null = null
let who = get(WHO) ?? SOMEONE
let role: Role = readRole()
let roleSite: SiteId = readRoleSite()
let newsId: string | null = null
let timer = 0
const mine = new Set<string>()
const listeners = new Set<() => void>()

let seen: Box | undefined, state: Entry[] = []
function look(): Shared {
  // The same list has to stay the same object, or everything worked out from it is worked out again.
  if (seen !== box) { seen = box; state = settle([...box.list, ...box.add].filter((a) => !box.remove.includes(a.id))) }
  const news = state.find((a) => a.id === newsId) ?? null
  return { state, news, mine: !!news && mine.has(news.id), live, waiting: box.add.length + box.remove.length, who, role, roleSite }
}
let view = look()
const publish = () => { view = look(); listeners.forEach((l) => l()) }
const save = () => { put(KEY, JSON.stringify(box)); publish() }
function announce(id: string) {
  newsId = id
  clearTimeout(timer)
  timer = window.setTimeout(() => { newsId = null; publish() }, 9000)
}

// Changes made here

export function commit(change: Action) {
  // crypto.randomUUID is missing on a phone that opens the app over plain http.
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  mine.add(id)
  box = { ...box, add: [...box.add, { ...change, id, by: who.trim() || SOMEONE, at: Date.now() }] }
  announce(id)
  save()
  void send()
}
export function remove(ids: string[]) {
  box = { ...box, add: box.add.filter((a) => !ids.includes(a.id)), remove: [...box.remove, ...ids] }
  save()
  void send()
}
const all = () => [...box.list, ...box.add].map((a) => a.id)
export const clear = () => remove(all())
/** From the raw list, for when a change stops the screens from drawing. */
export const undoLatest = () => remove(all().filter((id) => !box.remove.includes(id)).slice(-1))
export function setWho(name: string) { who = name; put(WHO, name); publish() }
export function setRole(next: Role, site?: SiteId) {
  role = next
  put(ROLE_KEY, next)
  if (site) { roleSite = site; put(ROLE_SITE_KEY, site) }
  publish()
}
export function ownerPin() { return get(PIN_KEY) ?? DEFAULT_PIN }
export function setOwnerPin(pin: string) { if (/^\d{4,6}$/.test(pin)) put(PIN_KEY, pin) }
export function verifyOwnerPin(pin: string) { return pin.trim() === ownerPin() }

// The records behind the list, imported on one screen and used by all

/** The import the server is on. Undefined until it has said. */
let wanted: string | undefined, refused: string | undefined, fetching = false
/** Switches this screen to the server's records. Records load with the page, so it reloads; the outbox is saved and carries on. */
async function matchRecords() {
  if (wanted === undefined || wanted === DATASET_ID || wanted === refused || fetching) return
  fetching = true
  const id = wanted
  try {
    if (id) {
      const got = await (await fetch(`${PATH}/data`, { signal: AbortSignal.timeout(8000) })).json() as { id: string; records: unknown } | null
      const checked = validateScenarioJson(JSON.stringify(got?.records ?? null))
      if (!checked.ok) { refused = id; return }
      saveCustomDataset({ ...checked.dataset, id: got!.id })
    } else clearCustomDataset()
    location.reload()
  } catch { /* no signal, or no room to save: the next message tries again */ } finally { fetching = false }
}
/** Gives every screen these records, or the sample when null. False if the server didn't take them. */
export async function shareRecords(records: Dataset | null) {
  try {
    const r = await fetch(`${PATH}/data`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ records }), signal: AbortSignal.timeout(8000) })
    if (!r.ok) return false
    wanted = (await r.json()).data
    await matchRecords()
    return true
  } catch { return false }
}

// Talking to the server

let started = false
/** Takes in the server's list. `sent` is what it has just confirmed, so that can leave the outbox. */
function take(got: { version: number; list: Entry[]; data?: string }, sent = EMPTY) {
  if (got.version >= box.version) wanted = got.data
  const known = new Set([...box.list, ...box.add].map((a) => a.id))
  const waiting = new Set(box.add.map((a) => a.id))
  const list = got.version >= box.version ? got.list : box.list
  const done = new Set([...list, ...sent.add].map((a) => a.id))
  box = {
    version: Math.max(got.version, box.version), list,
    add: box.add.filter((a) => !done.has(a.id)),
    remove: box.remove.filter((id) => !sent.remove.includes(id)),
  }
  // What was already there when the page opened is not news.
  const fresh = started ? list.findLast((a) => !known.has(a.id)) : undefined
  started = true
  if (fresh) announce(fresh.id)
  save()
  // A change made here can reach the server too late to apply, such as after hours without signal. Say so.
  const late = view.state.findLast((a) => a.lost && waiting.has(a.id))
  if (late) { announce(late.id); publish() }
}

let sending = false
async function send() {
  if (sending || !(box.add.length + box.remove.length)) return
  sending = true
  const { add, remove } = box
  let ok = false
  try {
    const r = await fetch(PATH, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ add, remove }), signal: AbortSignal.timeout(8000),
    })
    if (r.ok) { take(await r.json(), { ...EMPTY, add, remove }); ok = true }
  } catch { /* no signal or no server: it stays in the outbox and goes with the next message from the server */ }
  sending = false
  if (ok) void send()
}

let line: EventSource | undefined
let heard = 0
function setLive(on: boolean) { if (live !== on) { live = on; publish() } }
function hear() { heard = Date.now(); setLive(true); void send(); void matchRecords() }
function connect() {
  line?.close()
  heard = Date.now()
  line = new EventSource(PATH)
  line.onmessage = (e) => { take(JSON.parse(e.data)); hear() }
  line.addEventListener('ping', hear)
  line.onerror = () => setLive(false)
}
connect()
// A dropped wifi connection can look open for minutes. The server speaks every 10 seconds, so silence means it's gone.
setInterval(() => { if (Date.now() - heard > 25_000) { setLive(false); connect() } }, 5000)
window.addEventListener('online', connect)
window.addEventListener('offline', () => setLive(false))
document.addEventListener('visibilitychange', () => { if (!document.hidden) connect() })

// Another tab in this browser. Each tab keeps what it is still sending, so neither can lose the other's change.
window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  const other = read()
  const newer = other.version > box.version ? other : box
  const add = [...box.add, ...other.add.filter((a) => !box.add.some((b) => b.id === a.id))].filter((a) => !newer.list.some((x) => x.id === a.id))
  box = { version: newer.version, list: newer.list, add, remove: [...new Set([...box.remove, ...other.remove])] }
  publish()
})

export const useShared = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => view)
