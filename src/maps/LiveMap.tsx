import { Map as Live, Marker, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { loadMapStyle } from './borders'
import type { Spot } from '../domain/data'

const lngLat = ([lat, lng]: Spot): [number, number] => [lng, lat]

interface Props {
  centre: Spot
  spot?: Spot
  pick?: (spot: Spot) => void
  pin: ReactNode
  /** How close to start when there is no pin yet. */
  zoom?: number
}

/** Keep the basic map usable while street tiles load, and if the connection or WebGL fails. */
export default function LiveMap({ centre, spot, pick, pin, zoom = 13.1 }: Props) {
  const box = useRef<HTMLDivElement>(null), tap = useRef(pick)
  const [map, setMap] = useState<Live | null>(null)
  useEffect(() => { tap.current = pick })

  useEffect(() => {
    let cancelled = false
    let failed = false
    let live: Live | undefined
    loadMapStyle().then((style) => {
      if (cancelled || !box.current) return
      try {
        live = new Live({
          container: box.current, style,
          center: lngLat(spot ?? centre), zoom: spot ? 14.1 : zoom,
          interactive: !!pick, attributionControl: false, scrollZoom: false,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, doubleClickZoom: false,
        })
      } catch { return }
      const instance = live
      const fallback = () => { failed = true; setMap(null) }
      instance.on('error', fallback)
      instance.on('webglcontextlost', fallback)
      instance.once('load', () => { if (!failed && !cancelled) setMap(instance) })
      if (pick) {
        instance.touchZoomRotate.disableRotation()
        instance.addControl(new NavigationControl({ showCompass: false }))
        instance.on('click', ({ lngLat }) => tap.current?.([+lngLat.lat.toFixed(5), +lngLat.wrap().lng.toFixed(5)]))
      }
    }).catch(() => {})
    return () => { cancelled = true; failed = true; live?.remove() }
  }, [])

  // Preserve pan and zoom when dropping a pin. Bring it back into view after a paste or a tap near the edge.
  useEffect(() => {
    if (!map) return
    const center = lngLat(spot ?? centre)
    const { x, y } = map.project(center)
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    if (!spot) map.jumpTo({ center, zoom })
    else if (!tap.current || !map.getBounds().contains(center)) map.jumpTo({ center, zoom: 14.1 })
    else if (x < 96 || x > w - 96 || y < 55 || y > h - 24) map.easeTo({ center, duration: 220 })
  }, [map, centre.join(), spot?.join()])

  return (
    <div className={map ? 'livemap on' : 'livemap'} inert={!map || !pick}>
      <div ref={box} />
      {map && spot && <Mark map={map} at={spot}>{pin}</Mark>}
    </div>
  )
}

function Mark({ map, at, children }: { map: Live; at: Spot; children: ReactNode }) {
  const [el] = useState(() => document.createElement('div'))
  useEffect(() => {
    const mark = new Marker({ element: el }).setLngLat(lngLat(at)).addTo(map)
    el.setAttribute('role', 'presentation')
    el.removeAttribute('aria-label')
    return () => { mark.remove() }
  }, [map, at.join()])
  return createPortal(children, el)
}
