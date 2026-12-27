import { useSyncExternalStore } from 'react'
import { cloud, problem, type Problem } from './cloud'
import type { SiteId, Worker } from '../domain/data'
import { companyId, onPhotos } from './store'

/*
 * Photos of sites and workers, shared with the company. The files are private: each one is shown through a link that
 * stops working after some hours. Each photo is shrunk before it is sent, which also drops the hidden details a phone
 * adds, such as the exact location.
 */
export interface Photo {
  id: string; of: string; at: number; coverAt: number; url: string; path: string
  /** The month it shows, such as '2026-08': the one it was added to on the timeline, else when it was added. */
  month: string
  /** Added to an earlier month. It only stands for the site today if someone chose it as cover. */
  past: boolean
  by?: string
}

export const ofSite = (id: SiteId) => `site:${id}`
/** The name is part of the key: if an added worker is undone, the next one can reuse the number but not the face. */
export const ofWorker = (w: Worker) => `worker:${w.id}:${w.name}`.slice(0, 160)

/**
 * A photo of an earlier month is kept as 'site:<id>@2026-08'. The database lets a supervisor add only for a subject that
 * is exactly one of their sites, so it takes these from the office alone.
 */
export function readSubject(subject: string): { of: string; month?: string } {
  const [, of, month] = /^(site:.+)@(\d{4}-\d\d)$/.exec(subject) ?? []
  return of ? { of, month } : { of: subject }
}

const LONGEST = 1600, LINK_HOURS = 12
let list: Photo[] = []
/** crypto.randomUUID only exists on https pages, and phones on the same wifi open this over http. */
const uuid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
let asked = false
const links = new Map<string, { url: string; until: number }>()
const listeners = new Set<() => void>()
const publish = (next: Photo[]) => { list = next; listeners.forEach((l) => l()) }



async function load() {
  asked = true
  const [{ data, error }, team] = await Promise.all([
    cloud.from('photos').select('id, subject, path, at, cover_at, added_by').order('at', { ascending: false }).limit(1000),
    cloud.from('members').select('user_id, name'),
  ])
  if (error) { asked = false; return }
  const old = data.map((p) => p.path as string).filter((p) => (links.get(p)?.until ?? 0) < Date.now())
  for (let i = 0; i < old.length; i += 200) {
    const { data: made } = await cloud.storage.from('photos').createSignedUrls(old.slice(i, i + 200), LINK_HOURS * 3600)
    for (const m of made ?? []) if (m.path && m.signedUrl) links.set(m.path, { url: m.signedUrl, until: Date.now() + (LINK_HOURS - 1) * 3600_000 })
  }
  publish(data.flatMap((p) => {
    const link = links.get(p.path)
    const at = Date.parse(p.at), { of, month } = readSubject(p.subject)
    return link ? [{
      id: p.id, of, at, coverAt: Date.parse(p.cover_at), url: link.url, path: p.path,
      month: month ?? new Date(at).toLocaleDateString('en-CA').slice(0, 7), past: !!month, by: team.data?.find((m) => m.user_id === p.added_by)?.name,
    }] : []
  }))
}
onPhotos(() => { if (asked) void load() })

export async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, LONGEST / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * k))
  canvas.height = Math.max(1, Math.round(picture.height * k))
  canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/jpeg', 0.82))
}
const sorry = (p: Problem) => (p.code === 'offline' ? "No connection, so the photo wasn't saved. Try again when you have signal." : "The photo couldn't be saved. Try again in a minute.")

/** Adds what it can and says in plain words what it could not. */
export async function addPhotos(of: string, files: File[], only = false, month?: string): Promise<string | null> {
  let unread = 0
  for (const file of files) {
    let blob: Blob
    try { blob = await shrink(file) } catch { unread++; continue }
    const id = uuid(), company = companyId(), path = `${company}/${id}.jpg`
    const older = only ? list.filter((p) => p.of === of) : []
    const up = await cloud.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' })
    if (up.error) { await load(); return sorry(problem(up.error)) }
    const { error } = await cloud.from('photos').insert({ id, company_id: company, subject: month ? `${of}@${month}` : of, path })
    if (error) { void cloud.storage.from('photos').remove([path]); await load(); return sorry(problem(error)) }
    for (const p of older) await removePhoto(p.id)
  }
  await load()
  return !unread ? null : unread === files.length ? "Couldn't open that file. Use a JPG or PNG photo." : `${unread} of ${files.length} files couldn't be opened. The rest were added.`
}

/** Says what went wrong, or null. A supervisor can only remove photos they added. */
export async function removePhoto(id: string): Promise<string | null> {
  const gone = list.find((p) => p.id === id)
  const { data, error } = await cloud.from('photos').delete().eq('id', id).select('id')
  if (error) return "The photo couldn't be removed. Try again in a minute."
  if (!data.length) return 'Only the office, or whoever added this photo, can remove it.'
  if (gone) await cloud.storage.from('photos').remove([gone.path])
  publish(list.filter((p) => p.id !== id))
  return null
}

export async function makeCover(id: string) {
  const at = new Date()
  const { error } = await cloud.from('photos').update({ cover_at: at.toISOString() }).eq('id', id)
  if (!error) publish(list.map((p) => (p.id === id ? { ...p, coverAt: at.getTime() } : p)))
}

const useAll = () => useSyncExternalStore((l) => { listeners.add(l); if (!asked) void load(); return () => listeners.delete(l) }, () => list)
export const usePhotos = (of: string) => useAll().filter((p) => p.of === of)
/** The chosen cover, else the newest photo. A photo's two times are the same until someone chooses it. */
export function useCover(of: string): string | null {
  return usePhotos(of).filter((p) => !p.past || p.coverAt !== p.at).reduce<Photo | null>((a, p) => (!a || p.coverAt > a.coverAt ? p : a), null)?.url ?? null
}
