import { useState } from 'react'
import { TRADES, TRADE_NAME, type SiteId } from '../domain/data'
import { Portrait } from './Art'
import { monthName, shortDate } from '../domain/dates'
import { Icon } from './Icon'
import * as ops from '../domain/ops'
import { addPhotos, ofSite, usePhotos } from '../services/photos'
import { SitePicture } from './SitePhotos'
import { Bars, cap, useApp } from '../app/shared'

/** The month's own photos, which the owner and manager can add to. Without one, today's in grey with a note, so it is never mistaken for the past. */
export function PointPicture({ site, point }: { site: SiteId; point: ops.Point }) {
  const { role } = useApp()
  const month = point.date.slice(0, 7), past = point.when === 'past'
  const photos = usePhotos(ofSite(site)).filter((p) => past && p.month === month)
  const [picked, setPicked] = useState<string | null>(null)
  const [broken, setBroken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const shown = photos.find((p) => p.id === picked) ?? photos[0]
  const src = past ? shown?.url ?? point.month.photo : undefined
  const add = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])]
    input.value = ''
    if (!files.length) return
    setBusy(true); setPicked(null)
    setProblem(await addPhotos(ofSite(site), files, false, month))
    setBusy(false)
  }
  const note = problem ?? (!past ? 'Photo from today' : !src ? `No photo from ${monthName(month)}` : src === broken ? "Can't load this photo without a connection" : shown ? (shown.by ? `Added by ${shown.by}` : '') : '')
  return (
    <>
      {src && src !== broken ? <img className="scene" src={src} alt={`The site in ${monthName(month)}`} onError={() => setBroken(src)} /> : <span className="faded"><SitePicture site={site} /></span>}
      <span className="nophoto" role="status">{note}</span>
      {photos.length > 1 && (
        <div className="monthphotos" role="group" aria-label={`Photos from ${monthName(month)}`}>
          {photos.map((p, i) => <button key={p.id} aria-pressed={p === shown} aria-label={`Photo ${i + 1} of ${photos.length}`} onClick={() => setPicked(p.id)}><img src={p.url} alt="" /></button>)}
        </div>
      )}
      {past && role !== 'supervisor' && <label className="photobtn"><Icon name="camera" />{busy ? 'Adding…' : 'Add photo'}<input type="file" accept="image/*" multiple disabled={busy} aria-label={`Add photos of ${monthName(month)}`} onChange={(e) => void add(e.currentTarget)} /></label>}
    </>
  )
}

export function Slider({ points, at, set }: { points: ops.Point[]; at: number; set: (i: number) => void }) {
  const now = points.findIndex((p) => p.when === 'now'), last = points.length - 1, p = points[at]
  return (
    <div className="slider" style={{ '--at': at / last, '--now': now / last } as React.CSSProperties}>
      <input type="range" min={0} max={last} step={1} value={at} aria-label="Move through time" aria-valuetext={p.when === 'now' ? 'Today' : p.when === 'past' ? monthName(p.date.slice(0, 7)) : `${shortDate(p.date, true)}, ${p.what}`} onChange={(e) => set(Number(e.target.value))} />
      <p aria-hidden="true">{now > 0 && <span>Start</span>}<button tabIndex={-1} className={at === now ? 'on' : ''} onClick={() => set(now)}>Today</button>{now < last && <span>Handover</span>}</p>
    </div>
  )
}

/** What a past month was like, or what a coming stage looks like at today's pace. */
export function PointFacts({ site, point: p }: { site: SiteId; point: ops.Point }) {
  const { state, money } = useApp()
  if (p.when === 'now') return null
  const budget = ops.site(state, site).budget, over = p.spent - budget, behind = p.planned - p.built
  const people = p.when === 'past' ? TRADES.filter((t) => p.month.crew[t]) : []
  return (
    <>
      <p className="work"><strong>{p.when === 'past' ? monthName(p.date.slice(0, 7)) : `Around ${shortDate(p.date, true)}`}</strong>{p.what}</p>
      <div className="then"><Bars done={p.built} spent={Math.round((p.spent / budget) * 100)} /></div>
      {p.when === 'past' ? (
        <>
          <p className="line"><span>Against the plan</span><b className={behind > 3 ? 'bad' : ''}>{behind > 0 ? `${behind}% behind` : behind < 0 ? `${-behind}% ahead` : 'On plan'}</b></p>
          {money && <p className="line"><span>Spent that month</span><b>{ops.crore(p.cost)}</b></p>}
          {money && <p className="line"><span>Spent since the start</span><b>{ops.crore(p.spent)}</b></p>}
          <section className="part">
            <h3>Crew on a usual day <small>{people.reduce((n, t) => n + p.month.crew[t], 0)}</small></h3>
            <ul className="thencrew">{people.map((t) => <li key={t}><Portrait trade={t} /><b>{p.month.crew[t]}</b><span>{cap(TRADE_NAME[t][p.month.crew[t] === 1 ? 0 : 1])}</span></li>)}</ul>
          </section>
        </>
      ) : (
        <>
          <p className="line"><span>Planned for</span><b>{shortDate(p.due, true)}</b></p>
          <p className="line"><span>At today's pace</span><b className={p.late > 0 ? 'bad' : 'ok'}>{p.late > 0 ? `${p.late} ${p.late === 1 ? 'day' : 'days'} late` : p.late < 0 ? `${-p.late} ${p.late === -1 ? 'day' : 'days'} early` : 'On time'}</b></p>
          {money && <p className="line"><span>Spent by then</span><b>{ops.crore(p.spent)}</b></p>}
          {money && over > 0 && <p className="line"><span>Over the budget of {ops.crore(budget)}</span><b className="bad">{ops.crore(over)}</b></p>}
          <p className="soft">An estimate. It assumes work and spending go on as they have so far.</p>
        </>
      )}
    </>
  )
}
