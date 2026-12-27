import { lazy, Suspense, useEffect, useState, type MouseEvent, type ReactNode } from 'react'
import type { Site, SiteId, Spot } from '../domain/data'
import { HIGHWAY, ISLANDS, LANES, RAIL, RIVERS, ROADS, SEA } from './geo'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Confirm, Plate, useApp } from '../app/shared'
import { fromStation, nearLine, nearestStation, readPlaces, readSpot, stationAt, toSpot, UNITS, type Place } from './spot'

/** A megabyte, so it's fetched only when a map is on screen. If that fails, the drawn map does the job. */
const LiveMap = lazy(() => import('./LiveMap').catch(() => ({ default: () => <></> })))
const stationOf = (s: Site) => s.stop ?? s.name
const describe = (spot: Spot, station?: string) => station && nearLine(spot, station)
  ? fromStation(spot, station).text
  : `Pinned at ${spot.join(', ')}.`
/** The middle of India, shown until a place is picked. */
const INDIA: Spot = [22.5, 79]

/** The ground around a station, north up, with the site's sign planted where it really is. With `pick`, a tap moves the site. */
function SiteMap({ station, sign, spot, pick }: { station?: string; sign: ReactNode; spot?: Spot; pick?: (spot: Spot) => void }) {
  // The drawn map covers only the sample coast. Elsewhere the live map does the work.
  const local = !!station && (!spot || nearLine(spot, station))
  const [x, y] = stationAt(station ?? 'Virar'), at = spot && fromStation(spot, station ?? 'Virar')
  const shape = pick ? 1.4 : 1.85
  const wide = Math.max(34, local && at ? Math.abs(at.east) * UNITS * 1.75 : 0, local && at ? Math.abs(at.north) * UNITS * shape * 2.1 : 0)
  const tall = wide / shape
  const tap = (e: MouseEvent<HTMLElement>) => {
    // The live map answers its own taps, and knows a tap from a drag.
    if (!pick || !local || (e.target as Element).closest('.livemap, small')) return
    const box = e.currentTarget.getBoundingClientRect()
    pick(toSpot(x - ((e.clientY - box.top) / box.height - 0.5) * 2 * tall, y + ((e.clientX - box.left) / box.width - 0.5) * 2 * wide))
  }
  const dot = <span className={`stationdot ${at && at.east > 0 ? 'left' : ''}`}><b>{station} station</b></span>
  const pin = <span className="pin">{sign}</span>
  return (
    <div className={`sitemap ${pick ? 'picking' : ''}`} style={{ aspectRatio: shape }} onClick={tap}>
      {local ? <>
      <svg viewBox={`${y - wide} ${-x - tall} ${2 * wide} ${2 * tall}`} role="img" aria-label={at ? `Map. The site is ${at.text}.` : `Map around ${station} station`}>
        {/* geo.ts has north to the right. A quarter turn puts it at the top. */}
        <g transform="rotate(-90)">
          <path d={SEA} className="shallow" /><path d={SEA} className="sea" /><path d={ISLANDS} className="land" /><path d={RIVERS} className="river" />
          <path d={LANES} className="lane" /><path d={ROADS} className="road-edge" /><path d={ROADS} className="road" />
          <path d={HIGHWAY} className="road-edge main" /><path d={HIGHWAY} className="road main" />
          <path d={RAIL} className="rail" /><path d={RAIL} className="sleepers" />
        </g>
      </svg>
      <span className="anchor" style={{ left: '50%', top: '50%' }}>{dot}</span>
      {at && <span className="anchor" style={{ left: `${50 + (at.east * UNITS * 50) / wide}%`, top: `${50 - (at.north * UNITS * 50) / tall}%` }}>{pin}</span>}
      </> : <p className="nomap">{spot ? `Pin at ${spot.join(', ')}.` : 'Search for the town or village above, then tap the map.'}</p>}
      <Suspense><LiveMap centre={local ? toSpot(x, y) : INDIA} zoom={local ? undefined : 3.6} spot={spot} pick={pick} pin={pin} /></Suspense>
      <small>
        <span className="basic">Basic map · </span>
        <span className="provider"><a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a> © <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a> </span>
        © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
      </small>
    </div>
  )
}

/** Places by name, from OpenStreetMap. Only on request: its free search doesn't allow searching while you type. */
function PlaceSearch({ pick }: { pick: (spot: Spot) => void }) {
  const [text, setText] = useState('')
  const [found, setFound] = useState<Place[] | 'busy' | 'failed' | null>(null)
  useEffect(() => {
    const q = text.trim()
    if (q.length < 3) { setFound(null); return }
    const stop = new AbortController()
    let late: ReturnType<typeof setTimeout>, dropped = false
    // Ask only once typing pauses. The search is free and slows down anyone who sends it every letter.
    const wait = setTimeout(async () => {
      setFound((had) => (Array.isArray(had) && had.length ? had : 'busy'))
      late = setTimeout(() => stop.abort(), 8000)
      // Anywhere in India.
      const query = new URLSearchParams({ q, limit: '8', bbox: '68,6,97.5,35.7', lang: 'en' })
      let got: Place[] | 'failed' = 'failed'
      try {
        const r = await fetch(`https://photon.komoot.io/api/?${query}`, { signal: stop.signal })
        if (r.ok) got = readPlaces(await r.json())
      } catch { /* no internet, or too slow */ }
      clearTimeout(late)
      // An answer to words that have since changed is thrown away.
      if (!dropped) setFound(got)
    }, 300)
    return () => { dropped = true; clearTimeout(wait); clearTimeout(late); stop.abort() }
  }, [text])
  const note = found === 'busy' ? 'Searching…'
    : found === 'failed' ? "Search didn't work. Check the internet, or tap the map."
    : found?.length === 0 ? 'Nothing found. Try a village or road name, or tap the map.' : ''
  return (
    <>
      <label className="field">
        <span>Search for a place</span>
        <input id="place-search" type="search" enterKeyHint="search" value={text} maxLength={80} placeholder="Village, road or landmark" autoComplete="off"
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
      </label>
      <p role="status" className="placenote soft">{note}</p>
      {Array.isArray(found) && found.length > 0 && (
        <ul className="list places">
          {found.map((p, i) => (
            <li key={i}><button type="button" onClick={() => { pick(p.spot); setFound(null) }}><Icon name="pin" /><span className="main"><b>{p.name}</b><span>{p.where}</span></span></button></li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Search, tap the map, or paste from Google Maps. All fill the same box, so what you see is what gets saved. */
export function SpotPick({ station, sign, text, set, optional = false }: {
  station?: string; sign: ReactNode; text: string; set: (text: string) => void; optional?: boolean
}) {
  const { spot, problem } = readSpot(text)
  return (
    <section className="part location">
      <header>
        <h3>Site location</h3>
        {optional && (text ? <button className="textbtn" onClick={() => set('')}>{problem ? 'Clear' : 'Clear pin'}</button> : <small className="soft">Optional</small>)}
      </header>
      <PlaceSearch pick={(p) => set(p.join(', '))} />
      <SiteMap station={station} sign={sign} spot={spot} pick={(p) => set(p.join(', '))} />
      <p id="spot-help" role="status" className={`spothint ${problem ? 'bad' : ''}`}>
        <Icon name="pin" />{problem ?? (spot ? describe(spot, station) : 'Tap the map to drop a pin.')}
      </p>
      <label className="field">
        <span>Coordinates or full Google Maps link</span>
        <input id="spot" aria-describedby="spot-help" aria-invalid={!!problem} value={text} placeholder="19.45844, 72.79784" onChange={(e) => set(e.target.value)} autoComplete="off" spellCheck={false} />
      </label>
    </section>
  )
}

export function SpotSheet({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(state, site), was = ops.spotOf(state, site)?.join(', ') ?? ''
  const [text, setText] = useState(was)
  const { spot } = readSpot(text)
  const station = spot && nearLine(spot) ? nearestStation(spot) : undefined
  return (
    <>
      <h2>{s.name}</h2>
      <p className="soft">Tap the map to move the pin to the site entrance.</p>
      <SpotPick station={station} sign={<Plate site={site} />} text={text} set={setText} />
      {station && station !== stationOf(s) && <p className="note">New trips will use {station} station instead of {stationOf(s)}.</p>}
      <Confirm quiet next={spot && spot.join(', ') !== was ? ops.withSpot(state, site, spot) : null}>Save location</Confirm>
    </>
  )
}

/** Where a site is, and the way there. */
export function Location({ site }: { site: SiteId }) {
  const { state, open } = useApp()
  const s = ops.site(state, site), spot = ops.spotOf(state, site)
  const set = () => open({ kind: 'spot', site })
  return (
    <section className="part location">
      <header><h3>Location{s.sampleSpot && <small>Sample pin</small>}</h3>{spot && <button className="textbtn" onClick={set}>Change</button>}</header>
      {spot && <SiteMap station={nearLine(spot) ? stationOf(s) : undefined} sign={<Plate site={site} />} spot={spot} />}
      <div className="spotline">
        <p>{spot ? (ops.sites(state).length < 2 && !nearLine(spot, stationOf(s)) ? 'Pinned on the map.' : describe(spot, stationOf(s))) : 'Not set yet. Add it for a map and directions.'}</p>
        {spot ? <a className="btn small" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(spot.join())}`} target="_blank" rel="noreferrer"><Icon name="go" />Directions</a>
          : <button className="btn small" onClick={set}>Set pin</button>}
      </div>
    </section>
  )
}
