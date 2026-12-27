import { useState } from 'react'
import { TODAY, TRADE_NAME, WORKER_PHOTOS, type SiteId, type Trade, type Worker } from '../domain/data'
import { Hat } from './Hat'
import { monthName, monthShort } from '../domain/dates'
import { useT } from '../services/i18n'
import { Icon } from './Icon'
import * as ops from '../domain/ops'
import { addPhotos, makeCover, ofSite, ofWorker, removePhoto, useCover, usePhotos } from '../services/photos'
import { cap, useApp } from '../app/shared'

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
  const { state, close } = useApp()
  const t = useT()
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

  const hasExisting = photos.length > 0
  const buttons = (
    <div className="pair photoadd">
      <label className={`btn ${hasExisting ? 'photosecondary' : ''}`}><Icon name="camera" />{t('TakePhoto')}<input type="file" accept="image/*" capture={worker ? 'user' : 'environment'} disabled={busy} onChange={(e) => void add(e.currentTarget)} /></label>
      <label className="btn quiet photosecondary"><Icon name="picture" />{t('Choose')}<input type="file" accept="image/*" multiple={!worker} disabled={busy} onChange={(e) => void add(e.currentTarget)} /></label>
    </div>
  )
  if (worker) {
    const mine = photos[0]
    const at = ops.whereIs(state, worker)
    return (
      <>
        <h2 className="phototitle">{name}</h2>
        <div className="photosheet">
          <p className="photosub">{cap(TRADE_NAME[worker.trade][0])} · {at === 'camp' ? 'Labour camp' : ops.site(state, at).name}</p>
          <div className={`avatarframe ${mine ? 'filled' : 'empty'}`}>
            {mine ? (
              <>
                <img className="avatarimg" src={mine.url} alt={name} />
                <span className="avatarhat" aria-hidden="true"><Hat trade={worker.trade} /></span>
              </>
            ) : (
              <div className="avatarblank">
                <Hat trade={worker.trade} />
                <span>No photo yet</span>
              </div>
            )}
          </div>
          {buttons}
          <p role="status" className={problem ? 'bad photostatus' : 'soft photostatus'}>
            {busy ? 'Saving photo…' : problem ?? (mine ? 'Uploading a new photo replaces the current one.' : 'Helps supervisors verify attendance. Ask before taking a photo.')}
          </p>
          {mine && (
            <div className="photofooter">
              <button className="btn go" onClick={close}>{t('Done')}</button>
              <button
                className={`photodelete ${sure ? 'confirming' : ''}`}
                onClick={() => { if (!sure) return setSure(true); void removePhoto(mine.id).then(setProblem); setSure(false) }}
              >
                {sure ? 'Tap again to remove photo' : t('RemovePhoto')}
              </button>
            </div>
          )}
        </div>
      </>
    )
  }
  if (shown) {
    const isCover = shown.url === cover
    return (
      <>
        <h2 className="phototitle">{name}</h2>
        <div className="photosheet">
          <p className="photosub">{shown.past ? `${monthName(shown.month)} · ` : ''}Added {shown.by ? `by ${shown.by}, ` : ''}{when(shown.at)}{isCover ? ' · Cover photo' : ''}</p>
          <div className="sitephotoframe">
            <img className="bigphoto" src={shown.url} alt={`${name}, added ${when(shown.at)}`} />
          </div>
          <div className="pair photoadd">
            <button className="btn quiet photosecondary" onClick={() => pick(null)}>All photos</button>
            {isCover
              ? <button className="btn quiet photosecondary" disabled>Current cover</button>
              : <button className="btn quiet photosecondary" onClick={() => void makeCover(shown.id)}>Use as cover</button>}
          </div>
          <div className="photofooter">
            <button className="btn go" onClick={close}>Done</button>
            <button
              className={`photodelete ${sure ? 'confirming' : ''}`}
              onClick={() => { if (!sure) return setSure(true); void removePhoto(shown.id).then(setProblem); pick(null) }}
            >
              {sure ? 'Tap again to remove photo' : 'Remove photo'}
            </button>
          </div>
        </div>
      </>
    )
  }
  return (
    <>
      <h2 className="phototitle">{name} photos</h2>
      <div className="photosheet">
        <p className="photosub">{photos.length ? `${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} · Cover shows on the home screen` : 'Add real photos from the site'}</p>
        {buttons}
        <p role="status" className={problem ? 'bad photostatus' : 'soft photostatus'}>
          {busy ? 'Saving photo…' : problem ?? (photos.length ? 'Tap any photo to set it as the cover or remove it.' : 'Until you add one, the app shows a sample photo.')}
        </p>
        {photos.length > 0 && (
          <ul className="photogrid">
            {photos.map((p) => (
              <li key={p.id}><button onClick={() => pick(p.id)} aria-label={`${monthName(p.month)} photo, added ${when(p.at)}${p.url === cover ? ', cover' : ''}`}>
                <img src={p.url} alt="" loading="lazy" />{p.url === cover ? <span>Cover</span> : p.month !== TODAY.slice(0, 7) && <span className="monthtag">{monthShort(p.month)}</span>}
              </button></li>
            ))}
          </ul>
        )}
        {photos.length > 0 && (
          <div className="photofooter">
            <button className="btn go" onClick={close}>Done</button>
          </div>
        )}
      </div>
    </>
  )
}
