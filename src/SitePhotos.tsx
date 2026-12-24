import { useState } from 'react'
import { WORKER_PHOTOS, type SiteId, type Trade, type Worker } from './data'
import { Hat } from './Hat'
import { Icon } from './Icon'
import * as ops from './ops'
import { addPhotos, makeCover, ofSite, ofWorker, removePhoto, useCover, usePhotos } from './photos'
import { useApp } from './shared'

/** The site's own photo if there is one, otherwise a sample photo of that kind of building, or of an empty plot when work has just begun. */
export function SitePicture({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(state, site)
  const cover = useCover(ofSite(site)) ?? s.photo
  const [broken, setBroken] = useState<string | null>(null)
  if (cover && cover !== broken) return <img className="scene" src={cover} alt={`${s.name} site`} onError={() => setBroken(cover)} />
  return <img className="scene" src={`/sites/${ops.project(state, site).done < 5 ? 'plot' : s.kind}.jpg`} alt="" />
}

/** A worker's own photo with their trade's helmet in the corner, otherwise just the helmet. */
export function Face({ worker, trade, empty }: { worker: Worker; trade: Trade; empty?: boolean }) {
  const photo = useCover(ofWorker(worker)) ?? WORKER_PHOTOS[worker.name]
  const [broken, setBroken] = useState<string | null>(null)
  if (!photo || photo === broken) return <Hat trade={trade} empty={empty} />
  return <span className={`faceimg ${empty ? 'gone' : ''}`}><img src={photo} alt="" onError={() => setBroken(photo)} /><Hat trade={trade} /></span>
}

const when = (at: number) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export type PhotoOf = { site: SiteId } | { worker: number }

/** Photos of one site, or the one photo of a worker. */
export function PhotoSheet({ of: about }: { of: PhotoOf }) {
  const { state } = useApp()
  const worker = 'worker' in about ? ops.person(state, about.worker) : null
  const name = worker ? worker.name : ops.site(state, (about as { site: SiteId }).site).name
  const key = worker ? ofWorker(worker) : ofSite((about as { site: SiteId }).site)
  const photos = usePhotos(key)
  const cover = useCover(key)
  const [big, setBig] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const shown = photos.find((p) => p.id === big)

  const add = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])]
    input.value = ''
    if (!files.length) return
    setBusy(true); setProblem(null)
    setProblem(await addPhotos(key, files, !!worker))
    setBusy(false)
  }
  const pick = (id: string | null) => { setBig(id); setSure(false) }

  const buttons = (
    <div className="pair photoadd">
      <label className="btn"><Icon name="camera" />Take photo<input type="file" accept="image/*" capture={worker ? 'user' : 'environment'} disabled={busy} onChange={(e) => void add(e.currentTarget)} /></label>
      <label className="btn quiet"><Icon name="picture" />Choose<input type="file" accept="image/*" multiple={!worker} disabled={busy} onChange={(e) => void add(e.currentTarget)} /></label>
    </div>
  )
  if (worker) {
    const mine = photos[0]
    return (
      <>
        <h2>{name}'s photo</h2>
        {mine && <img className="bigphoto person" src={mine.url} alt={name} />}
        {buttons}
        <p role="status" className={problem ? 'bad photostatus' : 'soft photostatus'}>{busy ? 'Adding…' : problem ?? (mine ? 'A new photo replaces this one.' : 'Helps when marking attendance. Ask before you take it.')}</p>
        {mine && <button className="textbtn lone danger" onClick={() => { if (!sure) return setSure(true); void removePhoto(mine.id); setSure(false) }}>{sure ? 'Tap again to delete for good' : 'Delete photo'}</button>}
      </>
    )
  }
  if (shown) {
    return (
      <>
        <h2>{name} photo</h2>
        <img className="bigphoto" src={shown.url} alt={`${name}, added ${when(shown.at)}`} />
        <p className="soft">Added {when(shown.at)}</p>
        <div className="pair">
          <button className="btn quiet" onClick={() => pick(null)}>All photos</button>
          {shown.url === cover ? <button className="btn" disabled>This is the cover</button> : <button className="btn" onClick={() => void makeCover(shown.id)}>Use as cover</button>}
        </div>
        <button className="textbtn lone danger" onClick={() => { if (!sure) return setSure(true); void removePhoto(shown.id); pick(null) }}>{sure ? 'Tap again to delete for good' : 'Delete photo'}</button>
      </>
    )
  }
  return (
    <>
      <h2>{name} photos</h2>
      {buttons}
      <p role="status" className={problem ? 'bad photostatus' : 'soft photostatus'}>{busy ? 'Adding…' : problem ?? (photos.length ? 'The cover shows on the home screen.' : 'No photos yet. Until you add one, the app shows a sample photo.')}</p>
      {photos.length > 0 && (
        <ul className="photogrid">
          {photos.map((p) => (
            <li key={p.id}><button onClick={() => pick(p.id)} aria-label={`Photo added ${when(p.at)}${p.url === cover ? ', cover' : ''}`}>
              <img src={p.url} alt="" loading="lazy" />{p.url === cover && <span>Cover</span>}
            </button></li>
          ))}
        </ul>
      )}
    </>
  )
}
