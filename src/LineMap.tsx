import { useEffect, useRef, useState } from 'react'
import { PLACES, SITES, type PlaceId, type Trade } from './data'
import { HIGHWAY, ISLANDS, RAIL, RIVERS, SEA, SMALL_STATIONS, STATION } from './geo'
import * as ops from './ops'
import { HatShape } from './Hat'

const VIEW = { x: 40, y: 8, w: 1484, h: 470 }
const FLOOR = VIEW.y + VIEW.h
const pin = (p: PlaceId) => STATION[p === 'camp' ? 'palghar' : p]
const columnX = (p: PlaceId) => VIEW.x + (VIEW.w * (PLACES.indexOf(p) + 0.5)) / PLACES.length

/** Drops from the station, turns, and lands on that site's column. */
function leader(p: PlaceId) {
  const [x, y] = pin(p)
  const to = columnX(p)
  const turn = FLOOR - (p === 'camp' ? 30 : 16)
  const r = Math.min(12, Math.abs(to - x) / 2) * Math.sign(to - x)
  return `M${x} ${y}V${turn - 12}Q${x} ${turn} ${x + r} ${turn}H${to - r}Q${to} ${turn} ${to} ${turn + 12}V${FLOOR}`
}

export interface Trip { id: number; hats: { from: PlaceId; to: PlaceId; as: Trade }[] }
interface Props { state: ops.State; route: { from: PlaceId; to: PlaceId } | null; trip: Trip | null }

export function LineMap({ state, route, trip }: Props) {
  const rail = useRef<SVGPathElement>(null)
  // How far along the track each station sits.
  const [at, setAt] = useState<Partial<Record<PlaceId, number>>>({})

  useEffect(() => {
    const path = rail.current!
    const total = path.getTotalLength()
    const best = Object.fromEntries(PLACES.map((p) => [p, { d: Infinity, len: 0 }]))
    for (let len = 0; len <= total; len += 2) {
      const pt = path.getPointAtLength(len)
      for (const p of PLACES) {
        const d = Math.hypot(pt.x - pin(p)[0], pt.y - pin(p)[1])
        if (d < best[p].d) best[p] = { d, len }
      }
    }
    setAt(Object.fromEntries(PLACES.map((p) => [p, best[p].len])))
  }, [])

  const lit = route && at[route.from] !== undefined
    ? [at[route.from]!, at[route.to]!].sort((a, b) => a - b) : null

  return (
    <svg className="map" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} role="img"
      aria-label="Map of the coast from Virar to Dahanu with the five sites on the railway line. North is to the right.">
      <path d={SEA} className="shallow" />
      <path d={SEA} className="sea" />
      <path d={ISLANDS} className="land" />
      <path d={RIVERS} className="river" />
      <path d={HIGHWAY} className="road-edge" />
      <path d={HIGHWAY} className="road" />
      {PLACES.map((p) => <path key={p} d={leader(p)} className="leader" />)}
      <path d={RAIL} className="rail" ref={rail} />
      <path d={RAIL} className="sleepers" />
      {lit && <path d={RAIL} className="route" strokeDasharray={`0 ${lit[0]} ${lit[1] - lit[0]} 9999`} />}

      <text className="sea-name" x="215" y="136">Arabian Sea</text>
      <g className="north" transform="translate(1490 100)">
        <path d="M-26 0H6M-2-7 6 0-2 7" /><text x="-42" y="6">N</text>
      </g>

      {SMALL_STATIONS.map(([name, x, y]) => (
        <g key={name}>
          <circle cx={x} cy={y} r="3.500" className="halt" />
          <text x={x} y={y - 11} className="halt-name">{name}</text>
        </g>
      ))}
      {SITES.slice(1).map((s, i) => {
        const a = at[SITES[i].id], b = at[s.id]
        if (a === undefined || b === undefined) return null
        const mid = rail.current!.getPointAtLength((a + b) / 2)
        return <text key={s.id} className="minutes" x={mid.x} y={mid.y + 25}>{s.railMin - SITES[i].railMin} min</text>
      })}
      {SITES.map((s) => {
        const [x, y] = pin(s.id)
        const short = ops.siteDecisions(state, s.id).reduce((n, d) => n + (d.kind === 'gap' ? d.short : 0), 0)
        return (
          <g key={s.id} transform={`translate(${x} ${y})`}>
            <circle r="10" className={`stop ${ops.hasReported(state, s.id) ? '' : 'unknown'}`} />
            <text className="stop-name" x={s.id === 'saphale' ? -20 : 0} y="-20">{s.name}</text>
            {short > 0 && <g transform="translate(0 0)"><circle r="14" className="alarm" /><text className="alarm-n" y="6">{short}</text></g>}
          </g>
        )
      })}
      {trip && at.virar !== undefined && trip.hats.map((h, i) => (
        <Rider key={`${trip.id}-${i}`} path={rail.current!} from={at[h.from]!} to={at[h.to]!} trade={h.as} delay={i * 160} />
      ))}
    </svg>
  )
}

/** A hat travelling along the track. */
function Rider({ path, from, to, trade, delay }: { path: SVGPathElement; from: number; to: number; trade: Trade; delay: number }) {
  const g = useRef<SVGGElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ms = 700 + Math.abs(to - from) * 1.5
    const start = performance.now() + delay
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms))
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      const p = path.getPointAtLength(from + (to - from) * e)
      g.current?.setAttribute('transform', `translate(${p.x - 27} ${p.y - 38}) scale(1.5)`)
      if (g.current) g.current.style.opacity = t >= 1 || now < start ? '0' : '1'
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [path, from, to, delay])
  return <g ref={g} style={{ opacity: 0 }}><HatShape trade={trade} /></g>
}
