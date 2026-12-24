import { useSyncExternalStore } from 'react'
import type { SiteId, Worker } from './data'

/*
 * Photos of sites and workers, kept in this browser's file storage. Each one is shrunk before saving, which also
 * drops the hidden details a phone adds, such as the exact location. A shared server would replace only this file.
 */
export interface Photo { id: string; of: string; at: number; coverAt: number; url: string }
interface Saved { id: string; of: string; at: number; coverAt: number; blob: Blob }

export const ofSite = (id: SiteId) => `site:${id}`
/** The name is part of the key: if an added worker is undone, the next one can reuse the number but not the face. */
export const ofWorker = (w: Worker) => `worker:${w.id}:${w.name}`

const LONGEST = 1600
let list: Photo[] = []
let ready = false
const listeners = new Set<() => void>()
const publish = (next: Photo[]) => { list = next.sort((a, b) => b.at - a.at); listeners.forEach((l) => l()) }
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('nirmaanops-photos') : null

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('nirmaanops', 1)
  r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' })
  r.onsuccess = () => ok(r.result)
  r.onerror = () => no(r.error)
})
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction('photos', mode)
      const r = work(t.objectStore('photos'))
      t.oncomplete = () => ok(r.result)
      t.onerror = () => no(t.error)
      t.onabort = () => no(t.error)
    })
  } finally { db.close() }
}

async function load() {
  try {
    const saved = await run<Saved[]>('readonly', (s) => s.getAll())
    const known = new Map(list.map((p) => [p.id, p]))
    const next = saved.map(({ blob, ...p }) => ({ ...p, url: known.get(p.id)?.url ?? URL.createObjectURL(blob) }))
    for (const p of list) if (!next.some((n) => n.id === p.id)) URL.revokeObjectURL(p.url)
    publish(next)
  } catch { /* No file storage here, such as a private window. Photos last until the page closes. */ }
  ready = true
}
channel?.addEventListener('message', load)

async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, LONGEST / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * k))
  canvas.height = Math.max(1, Math.round(picture.height * k))
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/jpeg', 0.82))
}

/** Adds what it can and says in plain words what it could not. */
export async function addPhotos(of: string, files: File[], only = false): Promise<string | null> {
  let unread = 0, unsaved = false
  for (const [i, file] of files.entries()) {
    let blob: Blob
    try { blob = await shrink(file) } catch { unread++; continue }
    const at = Date.now() + i
    const photo = { id: `${of}-${at}-${Math.random().toString(36).slice(2, 7)}`, of, at, coverAt: at }
    const older = only ? list.filter((p) => p.of === of) : []
    publish([...list, { ...photo, url: URL.createObjectURL(blob) }])
    try { await run('readwrite', (s) => s.put({ ...photo, blob })) } catch { unsaved = true }
    for (const p of older) await removePhoto(p.id)
  }
  channel?.postMessage('changed')
  if (unread) return unread === files.length ? "Couldn't open that file. Use a JPG or PNG photo." : `${unread} of ${files.length} files couldn't be opened. The rest were added.`
  return unsaved ? "This phone's storage is full, so the photo will disappear when you close the app." : null
}

export async function removePhoto(id: string) {
  const gone = list.find((p) => p.id === id)
  publish(list.filter((p) => p.id !== id))
  if (gone) URL.revokeObjectURL(gone.url)
  try { await run('readwrite', (s) => s.delete(id)) } catch { /* only held in memory */ }
  channel?.postMessage('changed')
}

export async function makeCover(id: string) {
  const coverAt = Date.now()
  publish(list.map((p) => (p.id === id ? { ...p, coverAt } : p)))
  try {
    const saved = await run<Saved | undefined>('readonly', (s) => s.get(id))
    if (saved) await run('readwrite', (s) => s.put({ ...saved, coverAt }))
  } catch { /* only held in memory */ }
  channel?.postMessage('changed')
}

const useAll = () => useSyncExternalStore((l) => { listeners.add(l); if (!ready) void load(); return () => listeners.delete(l) }, () => list)
export const usePhotos = (of: string) => useAll().filter((p) => p.of === of)
/** The chosen cover, else the newest photo. */
export function useCover(of: string): string | null {
  return usePhotos(of).reduce<Photo | null>((a, p) => (!a || p.coverAt > a.coverAt ? p : a), null)?.url ?? null
}
