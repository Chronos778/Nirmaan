import { useId, type ReactNode } from 'react'
import type { Site } from './data'

const windows = (x0: number, y0: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number) =>
  Array.from({ length: cols * rows }, (_, i) => (
    <rect key={i} x={x0 + (i % cols) * dx} y={y0 + Math.floor(i / cols) * dy} width={w} height={h} className="win" />
  ))

/** Each project drawn front-on. `top` is the height the drawing starts at, so percent maps to real height. */
export const DRAWING: Record<Site['kind'], { top: number; art: ReactNode }> = {
  flats: { top: 6, art: <><path className="wall" d="M28 6h64v104H28Z" />{[20, 35, 50, 65, 80, 95].map((y) => <path key={y} className="slab" d={`M24 ${y}h72`} />)}{windows(34, 9, 4, 6, 14.500, 15, 8, 8)}</> },
  office: { top: 22, art: <><path className="wall" d="M22 22h76v88H22Z" />{[39.600, 57.200, 74.800, 92.400].map((y) => <path key={y} className="slab" d={`M22 ${y}h76`} />)}{windows(28, 26, 1, 5, 0, 17.600, 64, 9)}</> },
  school: { top: 50, art: <><path className="wall" d="M6 50h108v60H6Z" /><path className="slab" d="M3 80h114" />{windows(13, 57, 6, 1, 16.500, 0, 10, 14)}{windows(13, 88, 2, 1, 16.500, 0, 10, 14)}{windows(79, 88, 2, 1, 16.500, 0, 10, 14)}<path className="win" d="M52 88h16v22H52Z" /></> },
  shed: { top: 40, art: <><path className="wall" d="M6 110V62L60 40l54 22v48Z" /><path className="slab" d="M6 62h108" /><path className="win" d="M40 74h40v36H40Z" /><path className="slab" d="M40 83h40M40 92h40M40 101h40" /></> },
  clinic: { top: 58, art: <><path className="wall" d="M12 58h96v52H12Z" />{windows(20, 72, 2, 1, 16, 0, 10, 13)}{windows(74, 72, 2, 1, 16, 0, 10, 13)}<path className="win" d="M52 86h16v24H52Z" /><path className="cross" d="M57 64h6v5h5v6h-5v5h-6v-5h-5v-6h5Z" /></> },
}

/** The finished part is solid, the rest is an outline. The line shows how high the spending has reached. */
export function Building({ kind, done, spent }: { kind: Site['kind']; done: number; spent: number }) {
  const id = useId()
  const { top, art } = DRAWING[kind]
  const at = (pct: number) => 110 - (110 - top) * Math.min(1, pct / 100)
  return (
    <svg className="building" viewBox="0 0 132 116" role="img" aria-label={`${done}% built, ${spent}% of budget spent`}>
      <clipPath id={id}><rect x="0" y={at(done)} width="120" height="120" /></clipPath>
      <g className="plan">{art}</g>
      <g clipPath={`url(#${id})`} className="solid">{art}</g>
      <path className="ground" d="M0 110.500h124" />
      <path className={`level ${spent - done > 5 ? 'too' : ''}`} d={`M0 ${at(spent)}h118l6 -4v8l-6 -4`} />
    </svg>
  )
}
