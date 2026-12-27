import { useEffect, useRef, useState } from 'react'
import type { PlaceId, Trade } from '../domain/data'
import { HIGHWAY, ISLANDS, RAIL, RIVERS, SEA, SMALL_STATIONS } from './geo'
import * as ops from '../domain/ops'
import { HatShape } from '../components/Hat'
import { stationAt } from './spot'
import { say } from '../services/words'

const VIEW = { x: 40, y: 100, w: 1484, h: 372 }
const FLOOR = VIEW.y + VIEW.h
/** Where each place sits, and how high its name goes. A second site at a station stands beside the first, and a name that would run into another moves up a line. */
export function pins(state: ops.State) {
  const spot = new Map<PlaceId, { x: number; y: number; name: number }>()
  const used: Record<number, number> = {}
  const names: { x: number; y: number; half: number }[] = []
  // Sites from the records go first, so it's the new one that moves.
  for (const s of [...ops.sites(state)].sort((a, b) => Number(!!a.stop) - Number(!!b.stop))) {
    const [x0, y] = stationAt(s.stop ?? s.name)
    const n = used[x0] ?? 0, x = x0 + n * 28
    used[x0] = n + 1
    const name = { x, y: -20, half: s.name.length * 5.5 + 5 }
    while (names.some((o) => Math.abs(o.x - x) < o.half + name.half && Math.abs(o.y - y - name.y) < 20)) name.y -= 24
    names.push({ ...name, y: y + name.y })
    spot.set(s.id, { x, y, name: name.y })
  }
  const [x, y] = stationAt('palghar')
  spot.set('camp', { x, y, name: 0 })
  return spot
}

/** Drops from the station, turns, and lands on that site's column. */
function leader(p: PlaceId, { x, y }: { x: number; y: number }, places: PlaceId[]) {
  const to = VIEW.x + (VIEW.w * (places.indexOf(p) + 0.5)) / places.length
  const turn = FLOOR - (p === 'camp' ? 30 : 16)
  const r = Math.min(12, Math.abs(to - x) / 2) * Math.sign(to - x)
  return `M${x} ${y}V${turn - 12}Q${x} ${turn} ${x + r} ${turn}H${to - r}Q${to} ${turn} ${to} ${turn + 12}V${FLOOR}`
}

export interface Trip { id: string; hats: { from: PlaceId; to: PlaceId; as: Trade }[] }
interface Props { state: ops.State; route: { from: PlaceId; to: PlaceId } | null; trip: Trip | null; columns?: PlaceId[] }

export function LineMap({ state, route, trip, columns }: Props) {
  const rail = useRef<SVGPathElement>(null)
  const places = ops.places(state), sites = ops.sites(state)
  const spot = pins(state)
  // How far along the track each station sits.
  const [at, setAt] = useState<Partial<Record<PlaceId, number>>>({})

  useEffect(() => {
    const path = rail.current!
    const total = path.getTotalLength()
    const best = Object.fromEntries(places.map((p) => [p, { d: Infinity, len: 0 }]))
    for (let len = 0; len <= total; len += 2) {
      const pt = path.getPointAtLength(len)
      for (const p of places) {
        const d = Math.hypot(pt.x - spot.get(p)!.x, pt.y - spot.get(p)!.y)
        if (d < best[p].d) best[p] = { d, len }
      }
    }
    setAt(Object.fromEntries(places.map((p) => [p, best[p].len])))
  }, [places.map((p) => spot.get(p)!.x).join(), places.join()])

  const lit = route && at[route.from] !== undefined && at[route.to] !== undefined
    ? [at[route.from]!, at[route.to]!].sort((a, b) => a - b) : null

  return (
    <svg className="map" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} role="img"
      aria-label={`Map of the coast from Virar to Dahanu with the ${sites.length} sites on the railway line. North is to the right.`}>
      <path d={SEA} className="shallow" />
      <path d={SEA} className="sea" />
      <path d={ISLANDS} className="land" />
      <path d={RIVERS} className="river" />
      <path d={HIGHWAY} className="road-edge" />
      <path d={HIGHWAY} className="road" />
      {(columns ?? places).map((p) => <path key={p} d={leader(p, spot.get(p)!, columns ?? places)} className="leader" />)}
      <path d={RAIL} className="rail" ref={rail} />
      <path d={RAIL} className="sleepers" />
      {lit && <path d={RAIL} className="route" strokeDasharray={`0 ${lit[0]} ${lit[1] - lit[0]} 9999`} />}

      <text className="sea-name" x="215" y="136">{say('Arabian Sea', 'अरबी समुद्र', 'अरब सागर')}</text>
      <g className="north" transform="translate(440 130)">
        <path d="M-26 0H6M-2-7 6 0-2 7" /><text x="-42" y="6">N</text>
      </g>

      {SMALL_STATIONS.filter(([name]) => !sites.some((s) => s.stop === name)).map(([name, x, y]) => (
        <g key={name}>
          <circle cx={x} cy={y} r="3.500" className="halt" />
          <text x={x} y={y - 11} className="halt-name">{name}</text>
        </g>
      ))}
      {sites.slice(1).map((s, i) => {
        const a = at[sites[i].id], b = at[s.id]
        if (a === undefined || b === undefined || s.railMin === sites[i].railMin) return null
        const mid = rail.current!.getPointAtLength((a + b) / 2)
        return <text key={s.id} className="minutes" x={mid.x} y={mid.y + 25}>{s.railMin - sites[i].railMin} {say('min', 'मि.', 'मि.')}</text>
      })}
      {sites.map((s) => {
        const { x, y, name } = spot.get(s.id)!
        const short = ops.siteDecisions(state, s.id).reduce((n, d) => n + (d.kind === 'gap' ? d.short : 0), 0)
        return (
          <g key={s.id} transform={`translate(${x} ${y})`}>
            <circle r="10" className={`stop ${ops.hasReported(state, s.id) && !ops.stopped(state, s.id) ? '' : 'unknown'}`} />
            <text className="stop-name" x={s.id === 'saphale' ? -20 : 0} y={name}>{s.name}</text>
            {short > 0 && <g transform="translate(0 0)"><circle r="14" className="alarm" /><text className="alarm-n" y="6">{short}</text></g>}
          </g>
        )
      })}
      {trip?.hats.map((h, i) => at[h.from] !== undefined && at[h.to] !== undefined && (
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
