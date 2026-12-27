import { alertNews, forgetBooks, keepBook, keptBook } from './offline'
import * as ops from '../domain/ops'
import { useSyncExternalStore } from 'react'
import { call, cloud, getBook, Problem, type Book, type Me, type Refused, type Role, type Saved } from './cloud'
import { load, NOW, tick, type SiteId } from '../domain/data'
import type { Action, Entry } from '../domain/ops'
import { settle } from '../domain/settle'

export type { Role }

/*
 * Today's changes, shared by everyone in the company through Supabase. A change shows here at once and waits in the
 * outbox until the server has it, so a site with no signal can keep working and nothing is lost on a reload.
 */
interface Box { add: Entry[]; remove: string[] }
const EMPTY: Box = { add: [], remove: [] }
const get = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const put = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* private window: keep going in memory */ }
}
/** Each person has their own outbox for each day, so signing in as someone else on this phone never sends the wrong name. */
const boxKey = (user: string, day: string) => `nirmaan-out-${user}-${day}`
const readBox = (key: string): Box => { try { return { ...EMPTY, ...JSON.parse(get(key) ?? '{}') } } catch { return EMPTY } }

export interface Shared {
  state: Entry[]
  /** The change to announce for a few seconds, made here or by someone else. */
  news: Entry | null
  /** The news was made on this screen, so it can be undone from the message. */
  mine: boolean
  /** Whether the server is answering. */
  live: boolean
  /** Changes made here that the server doesn't have yet. */
  waiting: number
  /** Changes the server would not take, until someone has read about them. */
  refused: Refused[]
  company: { id: string; name: string }
  me: Me
  role: Role
  /** The first site a supervisor looks after. */
  roleSite: SiteId
  /** Whether this person may see money. The server never sends it to a supervisor. */
  money: boolean
  now: number
}

let book: Book
let version = 0, list: Entry[] = [], box: Box = EMPTY, refused: Refused[] = []
let live = true
let newsId: string | null = null
let timer = 0
const mine = new Set<string>()
const listeners = new Set<() => void>()

let view: Shared
let seen: Entry[] = [], seenBox: Box | undefined, state: Entry[] = []
function look(): Shared {
  // The same list has to stay the same object, or everything worked out from it is worked out again.
  if (seen !== list || seenBox !== box) { seen = list; seenBox = box; state = settle([...list, ...box.add].filter((a) => !box.remove.includes(a.id))) }
  const news = state.find((a) => a.id === newsId) ?? null
  const { company } = book
  // A site the office has removed is no longer anyone's to look after.
  const open = new Set(ops.sites(state).map((s) => s.id)), me = { ...book.me, sites: book.me.sites.filter((s) => open.has(s)) }
  return {
    state, news, mine: !!news && mine.has(news.id), live, waiting: box.add.length + box.remove.length, refused, company, me, role: me.role,
    roleSite: me.sites[0] ?? '', money: me.role !== 'supervisor', now: NOW,
  }
}
const publish = () => { view = look(); listeners.forEach((l) => l()) }
const save = () => { put(boxKey(book.me.id, book.day), box.add.length + box.remove.length ? JSON.stringify(box) : null); publish() }
function announce(id: string) {
  newsId = id
  clearTimeout(timer)
  timer = window.setTimeout(() => { newsId = null; publish() }, 9000)
}

// Changes made here

export function commit(change: Action) {
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  mine.add(id)
  box = { ...box, add: [...box.add, { ...change, id, by: book.me.name, at: Date.now(), own: true }] }
  announce(id)
  save()
  void send()
}
export function remove(ids: string[]) {
  box = { add: box.add.filter((a) => !ids.includes(a.id)), remove: [...box.remove, ...ids] }
  save()
  void send()
}
const all = () => [...list, ...box.add].map((a) => a.id).filter((id) => !box.remove.includes(id))
export const clear = () => remove(all())
/** From the raw list, for when a change stops the screens from drawing. */
export const undoLatest = () => remove(all().slice(-1))
export function gotRefused() { refused = []; publish() }

// Talking to the server

/** Takes in the server's list. `sent` is what it has just dealt with, so that can leave the outbox. */
function take(got: { version: number; edition: number; list: Entry[] }, sent = EMPTY) {
  // The records changed: a new day, an import, or someone's access. Everything has to be read again.
  if (got.edition !== book.edition) return reload()
  // A supervisor holds only their own people. When someone new is sent over, read the records again.
  if (book.me.role === 'supervisor' && got.version > version && unknownWorker(got.list)) return reload()
  const known = new Set([...list, ...box.add].map((a) => a.id)), waiting = new Set(box.add.map((a) => a.id))
  const newer = got.version >= version
  if (got.version > version || sent !== EMPTY) {
    if (newer) { version = got.version; list = got.list; keepBook(book.me.id, { ...book, version, list }) }
    const done = new Set([...list, ...sent.add].map((a) => a.id))
    box = { add: box.add.filter((a) => !done.has(a.id)), remove: box.remove.filter((id) => !sent.remove.includes(id)) }
    const fresh = list.findLast((a) => !known.has(a.id))
    if (fresh) { announce(fresh.id); if (!fresh.own) void alertNews(fresh.by, fresh.label) }
    save()
    // A change made here can reach the server too late to apply, such as after hours without signal. Say so.
    const late = view.state.findLast((a) => a.lost && waiting.has(a.id))
    if (late) { announce(late.id); publish() }
  }
}
function unknownWorker(got: Entry[]) {
  const held = new Set([...ops.everyone([]), ...got.flatMap((a) => a.hired ?? [])].map((w) => w.id))
  return got.some((a) => a.moves?.some((m) => !held.has(m.workerId)))
}
let leaving = false
function reload() { if (!leaving) { leaving = true; location.reload() } }
function setLive(on: boolean) { if (live !== on) { live = on; publish() } }

let sending = false
async function send() {
  if (sending || leaving || !(box.add.length + box.remove.length)) return
  sending = true
  const add = box.add.slice(0, 200), gone = box.remove.slice(0, 1000)
  let ok = false
  try {
    const got = await call<Saved>('save_changes', { p_day: book.day, p_add: add, p_remove: gone })
    if (got.refused.length) refused = [...refused, ...got.refused]
    take(got, { add, remove: gone })
    setLive(true)
    ok = true
  } catch (e) { failed(e) }
  sending = false
  if (ok) void send()
}
function failed(e: unknown) {
  const code = e instanceof Problem ? e.code : 'server'
  // The day moved on, or this person was taken off the team. Starting again sorts out which.
  if (code === 'day_closed' || code === 'not_a_member') return reload()
  setLive(false)
}

let asking = false
/** Asks for the list again. Realtime says when to, and a slow timer covers for it. */
export async function refresh() {
  if (asking || leaving) return
  asking = true
  try {
    const got = await call<Book | null>('get_book')
    if (!got || got.today > book.day || got.me.id !== book.me.id) return reload()
    take(got)
    setLive(true)
    void send()
  } catch (e) { failed(e) } finally { asking = false }
}

const photoWatchers = new Set<() => void>()
/** Runs when someone in the company adds or removes a photo. */
export const onPhotos = (l: () => void) => { photoWatchers.add(l) }
let photosAt = 0

/** The company this person last worked for, so someone taken off a team is told so and not just shown an empty start. */
const teamKey = (user: string) => `nirmaan-team-${user}`
export function lastTeam(user: string) { try { return localStorage.getItem(teamKey(user)) } catch { return null } }

/** Loads a book and starts keeping it up to date. Runs once per page: whatever replaces the records reloads the page. */
function start(got: Book) {
  book = got
  try { if (got.me.role !== 'owner') localStorage.setItem(teamKey(got.me.id), got.company.name) } catch { /* private window */ }
  load({ ...got.records, today: got.day, name: got.records.name ?? '' })
  version = got.version; list = got.list; box = readBox(boxKey(got.me.id, got.day))
  view = look()

  cloud.channel(`company-${got.company.id}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pulses', filter: `company_id=eq.${got.company.id}` }, ({ new: row }) => {
      const now = row as { version?: number; photos?: number }
      if ((now.version ?? 0) > version) void refresh()
      if (now.photos && now.photos !== photosAt) { photosAt = now.photos; photoWatchers.forEach((l) => l()) }
    })
    .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh() })
  setInterval(() => { if (!document.hidden) void refresh() }, 30_000)
  setInterval(() => { if (tick()) publish() }, 5_000)
  window.addEventListener('online', () => void refresh())
  window.addEventListener('offline', () => setLive(false))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { void refresh(); photoWatchers.forEach((l) => l()) } })
  // Another tab as the same person. Both send what they have, and the server ignores what it already knows.
  void send()
}

/** Changes left over from an earlier day. They still count if that day is open, so they go before anyone closes it. */
async function sendLeftovers(user: string, today: string) {
  const prefix = boxKey(user, '')
  const keys = (() => { try { return Object.keys(localStorage).filter((k) => k.startsWith(prefix) && k.slice(prefix.length) < today) } catch { return [] } })()
  for (const key of keys) {
    const { add, remove } = readBox(key)
    try {
      const got = await call<Saved>('save_changes', { p_day: key.slice(prefix.length), p_add: add, p_remove: remove })
      refused = [...refused, ...got.refused]
    } catch (e) {
      if (!(e instanceof Problem) || e.code !== 'day_closed') throw e
      refused = [...refused, ...add.map((a) => ({ id: a.id, label: a.label, why: 'It arrived after the day was closed' }))]
    }
    put(key, null)
  }
}

/** Everything needed before the first screen. Says whether this person is in a company. */
export async function openBook(user: string): Promise<boolean> {
  let got: Book | null
  try {
    await sendLeftovers(user, await call<string>('today'))
    got = await getBook()
  } catch (e) {
    // No signal: open what this phone last saw. Changes wait in the outbox as they do mid-day.
    got = keptBook(user)
    if (!got || !(e instanceof Problem && e.code === 'offline')) throw e
    start(got)
    setLive(false)
    return true
  }
  if (got) { keepBook(user, got); start(got) }
  return !!got
}

/** Changes the server doesn't have yet would be lost on a shared phone, so signing out asks about them first. */
export async function signOut() {
  await cloud.auth.signOut({ scope: 'local' }).catch(() => {})
  forgetBooks()
  location.reload()
}

export const useShared = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => view)
export const companyId = () => book.company.id
