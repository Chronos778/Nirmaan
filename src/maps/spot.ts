import { STOPS, type Spot } from '../domain/data'
import { SMALL_STATIONS, STATION } from './geo'

export const isStation = (name: string) => name.toLowerCase() in STATION || SMALL_STATIONS.some(([n]) => n === name)
/** Where a station sits on the map in geo.ts. */
export const stationAt = (name: string) => STATION[name.toLowerCase()] ?? SMALL_STATIONS.find(([n]) => n === name)!.slice(1) as [number, number]

// Degrees to the units in geo.ts and back, fitted to the nine stations: all land within three metres. Good for this coast only.
const toMap = ([lat, lng]: Spot) => [729.75 + 2211.34 * (lat - 19.7), 335.36 + 2095.65 * (lng - 72.8)]
export const toSpot = (x: number, y: number): Spot => [+((x - 729.75) / 2211.34 + 19.7).toFixed(5), +((y - 335.36) / 2095.65 + 72.8).toFixed(5)]
/** Map units in a kilometre. */
export const UNITS = 20
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']

/** A spot as seen from a station, in a straight line. East and north are in kilometres. */
export function fromStation(spot: Spot, station: string) {
  const [sx, sy] = stationAt(station), [x, y] = toMap(spot)
  const east = (y - sy) / UNITS, north = (x - sx) / UNITS, km = Math.hypot(east, north)
  const way = COMPASS[(Math.round(Math.atan2(east, north) / (Math.PI / 4)) + 8) % 8]
  return { east, north, km, text: km < 0.05 ? `At ${station} station` : `${km < 0.95 ? `${Math.round(km * 10) * 100} m` : `${km.toFixed(1)} km`} ${way} of ${station} station` }
}
export const nearestStation = (spot: Spot) => STOPS.map(([name]) => name).reduce((a, b) => (fromStation(spot, b).km < fromStation(spot, a).km ? b : a))
/** Beyond the railway corridor, keep the station chosen by the builder. */
export const nearLine = (spot: Spot, station = nearestStation(spot)) => fromStation(spot, station).km <= 25

/** Straight-line distance between two spots. */
export function kmBetween([a, b]: Spot, [c, d]: Spot) {
  const r = Math.PI / 180
  const h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

export function validSpot(v: unknown): v is Spot {
  if (!Array.isArray(v) || v.length !== 2 || !v.every(Number.isFinite)) return false
  // Street tiles use Web Mercator. Catch local pins copied in longitude-first order as well.
  return Math.abs(v[0]) <= 85.051129 && Math.abs(v[1]) <= 180 && !nearLine([v[1], v[0]])
}

/** The spot in what someone typed or pasted: two numbers, or a Google Maps link that holds them. A place's own pin (!3d) beats the middle of the screen (@). */
export function readSpot(text: string): { spot?: Spot; problem?: string } {
  if (!text.trim()) return {}
  const raw = text.trim().replace(/%2c/gi, ',').replace(/%20/gi, ' ')
  const pair = /^[(]?\s*(-?\d+(?:\.\d+)?)\s*(?:,|\s)\s*(-?\d+(?:\.\d+)?)\s*[)]?$/
  const url = /^https?:\/\/(?:[\w-]+\.)*google\.[a-z.]+\//i.test(raw)
  const found = url
    ? raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
      ?? raw.match(/[?&](?:destination|query|q|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?=&|#|$)/)
      ?? raw.match(/(?:@|\/place\/)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)(?=,|\/|\?|$)/)
    : raw.match(pair)
  if (!found) return { problem: raw.includes('goo.gl') ? 'A short link hides the pin. Copy the coordinates from Google Maps instead.' : 'Enter two numbers, like 19.45844, 72.79784, or a full Google Maps link.' }
  const spot: Spot = [Number(found[1]), Number(found[2])]
  if (!validSpot(spot)) return { problem: 'Check the numbers. Enter latitude first, then longitude.' }
  return { spot: [+spot[0].toFixed(5), +spot[1].toFixed(5)] }
}

export interface Place { name: string; where: string; spot: Spot }
/** What the place search sent back. It is someone else's text, so anything that isn't a usable place in India is left out. */
export function readPlaces(found: unknown): Place[] {
  const list = (found as { features?: unknown } | null)?.features
  if (!Array.isArray(list)) return []
  const places = list.flatMap((f) => {
    const p = f?.properties, at = f?.geometry?.coordinates
    const spot: Spot = [Number(Number(at?.[1]).toFixed(5)), Number(Number(at?.[0]).toFixed(5))]
    if (p?.countrycode !== 'IN' || typeof p.name !== 'string' || !validSpot(spot)) return []
    const where = [...new Set([p.street, p.district, p.city, p.county, p.state])].filter((w) => typeof w === 'string' && w !== p.name).join(', ')
    return [{ name: p.name as string, where, spot }]
  })
  // A town and its station often come back as two identical lines.
  return places.filter((a, i) => places.findIndex((b) => b.name === a.name && b.where === a.where) === i).slice(0, 5)
}
