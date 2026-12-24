import { useEffect, useMemo, useRef, useState } from 'react'
import { SITES, type PlaceId, type SiteId, type Trade } from './data'
import { ISLANDS, RAIL, RIVERS, SEA, STATION } from './geo'
import { HatShape } from './Hat'
import type { Trip } from './LineMap'
import * as ops from './ops'

/** Top to bottom on the phone, north first. The camp follows Palghar, where it is. */
export const NORTH_FIRST: PlaceId[] = ['dahanu', 'boisar', 'palghar', 'camp', 'saphale', 'virar']
const SITES_DOWN = NORTH_FIRST.filter((p): p is SiteId => p !== 'camp')

export interface Rows { width: number; height: number; strip: number; y: Record<PlaceId, number> }
interface Props { state: ops.State; trip: Trip | null; rows: Rows }

/**
 * The real coast and railway, stretched north to south so every station sits level with its row.
 * The list decides the spacing and the map follows, so the two always line up.
 */
export function PhoneMap({ state, trip, rows }: Props) {
  const rail = useRef<SVGPathElement>(null)
  const [at, setAt] = useState<Partial<Record<PlaceId, number>>>({})

  const drawn = useMemo(() => {
    const stops = SITES_DOWN.map((id) => ({ north: STATION[id][0], y: rows.y[id] }))
    const down = (north: number) => {
      let i = stops.findIndex((s, n) => n > 0 && north >= s.north)
      if (i < 0) i = stops.length - 1
      const a = stops[i - 1], b = stops[i]
      return a.y + ((a.north - north) / (a.north - b.north)) * (b.y - a.y)
    }
    const across = (east: number) => rows.strip * (0.06 + east * 0.00166)
    const place = (north: number, east: number) => ({ x: across(east), y: down(north) })
    const bend = (d: string) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, n, e) => {
      const p = place(Number(n), Number(e))
      return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    })
    return { sea: bend(SEA), islands: bend(ISLANDS), rivers: bend(RIVERS), rail: bend(RAIL), stop: (id: SiteId) => place(...STATION[id]) }
  }, [rows])

  useEffect(() => {
    const path = rail.current!
    const found: Partial<Record<PlaceId, number>> = {}
    const total = path.getTotalLength()
    for (const id of SITES_DOWN) {
      const s = drawn.stop(id)
      let best = Infinity
      for (let len = 0; len <= total; len += 1.5) {
        const p = path.getPointAtLength(len)
        const d = Math.hypot(p.x - s.x, p.y - s.y)
        if (d < best) { best = d; found[id] = len }
      }
    }
    setAt({ ...found, camp: found.palghar })
  }, [drawn])

  const palghar = drawn.stop('palghar')
  const campY = rows.y.camp
  return (
    <svg className="pmap" width={rows.width} height={rows.height} role="img" aria-label="The railway line from Dahanu in the north to Virar in the south, with the sea to the west.">
      <path d={drawn.sea} className="shallow" />
      <path d={drawn.sea} className="sea" />
      <path d={drawn.islands} className="land" />
      <path d={drawn.rivers} className="river" />
      <path className="leader" d={`M${palghar.x} ${palghar.y}C${palghar.x + 4} ${campY} ${palghar.x + 14} ${campY} ${rows.strip} ${campY}`} />
      {SITES_DOWN.map((id) => { const s = drawn.stop(id); return <path key={id} className="leader" d={`M${s.x} ${s.y}H${rows.strip}`} /> })}
      <path d={drawn.rail} className="rail" ref={rail} />
      <path d={drawn.rail} className="sleepers" />
      {SITES.map((s) => {
        const p = drawn.stop(s.id)
        const trouble = ops.siteDecisions(state, s.id).length > 0
        return <circle key={s.id} cx={p.x} cy={p.y} r={trouble ? 9 : 7} className={trouble ? 'alarm' : `stop ${ops.hasReported(state, s.id) ? '' : 'unknown'}`} />
      })}
      {trip && at.virar !== undefined && trip.hats.map((h, i) => (
        <Rider key={`${trip.id}-${i}`} from={at[h.from]!} to={at[h.to]!} trade={h.as} delay={250 + i * 220} point={(len) => rail.current!.getPointAtLength(len)} />
      ))}
    </svg>
  )
}

function Rider({ from, to, trade, delay, point }: { from: number; to: number; trade: Trade; delay: number; point: (len: number) => { x: number; y: number } }) {
  const g = useRef<SVGGElement>(null)
  const live = useRef({ from, to, point })
  live.current = { from, to, point }
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ms = 900 + Math.abs(live.current.to - live.current.from) * 3
    const start = performance.now() + delay
    let frame = 0
    const tick = (now: number) => {
      const { from, to, point } = live.current
      const t = Math.min(1, Math.max(0, (now - start) / ms))
      const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
      const p = point(from + (to - from) * e)
      g.current?.setAttribute('transform', `translate(${p.x - 20} ${p.y - 23}) scale(1.1)`)
      if (g.current) g.current.style.opacity = t >= 1 || now < start ? '0' : '1'
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [delay])
  return <g ref={g} style={{ opacity: 0 }}><HatShape trade={trade} /></g>
}
