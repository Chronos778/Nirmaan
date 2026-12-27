// Every site on one map, wherever in India it is.
import { LngLatBounds, Map as Live, Marker, NavigationControl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef, useState } from 'react'
import { loadMapStyle } from './borders'
import type { Spot } from '../domain/data'
import { say } from '../services/words'

export interface Pinned { id: string; name: string; spot: Spot }

export default function SitesMap({ pins, open }: { pins: Pinned[]; open: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null), go = useRef(open)
  const [failed, setFailed] = useState(false)
  useEffect(() => { go.current = open })
  const key = pins.map((p) => `${p.id}:${p.name}:${p.spot.join()}`).join('|')

  useEffect(() => {
    let cancelled = false
    let live: Live | undefined
    loadMapStyle().then((style) => {
      if (cancelled || !box.current) return
      try {
        const bounds = new LngLatBounds()
        pins.forEach((p) => bounds.extend([p.spot[1], p.spot[0]]))
        live = new Live({
          container: box.current, style,
          bounds, fitBoundsOptions: { padding: 56, maxZoom: 12 }, scrollZoom: false,
          dragRotate: false, pitchWithRotate: false, touchPitch: false,
        })
      } catch { setFailed(true); return }
      const map = live
      map.addControl(new NavigationControl({ showCompass: false }))
      map.on('webglcontextlost', () => setFailed(true))
      // Sites whose names would cover each other share one label, which zooms in to tell them apart.
      let marks: Marker[] = []
      const draw = () => {
        marks.forEach((m) => m.remove())
        const groups: { x: number; y: number; in: Pinned[] }[] = []
        for (const p of pins) {
          const { x, y } = map.project([p.spot[1], p.spot[0]])
          const near = groups.find((g) => Math.abs(g.x - x) < 90 && Math.abs(g.y - y) < 30)
          if (near) near.in.push(p)
          else groups.push({ x, y, in: [p] })
        }
        marks = groups.map((g) => {
          const [first] = g.in, el = document.createElement('button')
          el.type = 'button'; el.className = 'mapsite'
          el.textContent = g.in.length > 1 ? `${g.in.length} ${say('sites', 'साईट', 'साइट')}` : first.name
          el.title = g.in.map((p) => p.name).join(', ')
          el.addEventListener('click', () => {
            if (g.in.length === 1 || map.getZoom() >= 15) return go.current(first.id)
            const around = new LngLatBounds()
            g.in.forEach((p) => around.extend([p.spot[1], p.spot[0]]))
            map.fitBounds(around, { padding: 80, maxZoom: 15.5 })
          })
          return new Marker({ element: el, anchor: 'bottom' }).setLngLat([first.spot[1], first.spot[0]]).addTo(map)
        })
      }
      draw()
      map.on('zoomend', draw)
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; live?.remove() }
  }, [key])

  if (failed) return <p className="soft">{say("The map couldn't be shown here.", 'नकाशा दाखवता आला नाही.', 'नक्शा नहीं दिख सका.')}</p>
  return <div className="sitesmap" ref={box} aria-label={say('Map of your sites', 'साईटचा नकाशा', 'साइट का नक्शा')} />
}
