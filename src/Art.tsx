import { useId, type ReactNode } from 'react'
import { type Item, type Site, type Trade } from './data'
import { DRAWING } from './Building'
import { HatShape } from './Hat'

/* Pictures for the home screen. All drawn here, so they load with the app and work offline. */

const SKIN = ['#a9714b', '#8a5636', '#c08a5f', '#7a4a2e']
const DISC: Record<Trade, string> = {
  mason: '#e3e8ec', bar: '#fbdcd3', carpenter: '#d5ecd9', electrician: '#d6e4fa', plumber: '#ecdfd1', helper: '#fdeebd',
}
const LOOK: Record<Trade, { skin: number; shirt: string; vest: string; face: 'moustache' | 'plain' | 'beard' | 'woman' }> = {
  mason: { skin: 1, shirt: '#51708a', vest: '#ff8b2b', face: 'moustache' },
  bar: { skin: 0, shirt: '#3f4f59', vest: '#d9e021', face: 'beard' },
  carpenter: { skin: 2, shirt: '#8a5a3c', vest: '#ff8b2b', face: 'plain' },
  electrician: { skin: 0, shirt: '#33557f', vest: '#d9e021', face: 'moustache' },
  plumber: { skin: 3, shirt: '#5e7f78', vest: '#ff8b2b', face: 'plain' },
  helper: { skin: 2, shirt: '#b2486a', vest: '#d9e021', face: 'woman' },
}

/** Head and shoulders in an 80 by 80 box. */
export function Bust({ trade }: { trade: Trade }) {
  const { skin, shirt, vest, face } = LOOK[trade]
  const tone = SKIN[skin]
  return (
    <g>
      {face === 'woman' && <path d="M24 34c-3 12-2 20 2 26h28c4-6 5-14 2-26Z" fill="#2a1d18" />}
      <path d="M7 82c0-17 12-25 33-25s33 8 33 25Z" fill={shirt} />
      <path d="M33 46h14v11c0 5-3 8-7 8s-7-3-7-8Z" fill={tone} />
      <path d="M33 51c4 4 10 4 14 0v4c-4 4-10 4-14 0Z" opacity=".22" />
      <path d="M17 82V60.500l12-3.200L40 72l11-14.700 12 3.200V82Z" fill={vest} />
      <path d="M17 73h15.500l4 5H17ZM63 73H47.500l-4 5H63Z" fill="#fbf8e6" />
      <ellipse cx="40" cy="37" rx="13.500" ry="15.500" fill={tone} />
      {face === 'beard' && <path d="M27 39c0 10 5 14.500 13 14.500S53 49 53 39c-2 5-5 6-13 6s-11-1-13-6Z" fill="#2a1d18" />}
      <circle cx="34.500" cy="37.500" r="1.700" fill="#1d1513" /><circle cx="45.500" cy="37.500" r="1.700" fill="#1d1513" />
      {face === 'moustache' && <path d="M32.500 45.500c2-3 5.500-3 7.500-1.200 2-1.800 5.500-1.800 7.500 1.200-3 1.400-5.500 1-7.500-.3-2 1.300-4.500 1.700-7.500.3Z" fill="#2a1d18" />}
      {face !== 'moustache' && <path d="M35.500 45.500c2.500 2.200 6.500 2.200 9 0" fill="none" stroke={face === 'beard' ? '#f0d9c8' : '#5b2f20'} strokeWidth="1.700" strokeLinecap="round" />}
      {face === 'woman' && <circle cx="40" cy="33.800" r="1.200" fill="#bf3018" />}
      <g transform="translate(18.800 7.500) scale(1.180)"><HatShape trade={trade} /></g>
    </g>
  )
}

export function Portrait({ trade }: { trade: Trade }) {
  const id = useId()
  return (
    <svg className="portrait" viewBox="0 0 80 80" aria-hidden="true">
      <clipPath id={id}><circle cx="40" cy="40" r="40" /></clipPath>
      <g clipPath={`url(#${id})`}><path d="M0 0h80v80H0Z" fill={DISC[trade]} /><Bust trade={trade} /></g>
    </svg>
  )
}

/** Free workers: two people side by side. */
export function PairPortrait() {
  const id = useId()
  return (
    <svg className="portrait" viewBox="0 0 80 80" aria-hidden="true">
      <clipPath id={id}><circle cx="40" cy="40" r="40" /></clipPath>
      <g clipPath={`url(#${id})`}>
        <path d="M0 0h80v80H0Z" fill="#cfe5f1" />
        <g transform="translate(27 16) scale(.8)"><Bust trade="helper" /></g><g transform="translate(-6 16) scale(.8)"><Bust trade="mason" /></g>
      </g>
    </svg>
  )
}

/** Absent workers: a hat left on its hook. */
export const HookPortrait = () => (
  <svg className="portrait" viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r="40" fill="#e9ebe4" />
    <path d="M14 26h52" stroke="#a8815a" strokeWidth="7" strokeLinecap="round" />
    <path d="M40 26v7" stroke="#59625e" strokeWidth="3.500" strokeLinecap="round" />
    <g transform="translate(17.500 31) scale(1.250)" opacity=".85"><HatShape trade="mason" /></g>
  </svg>
)

// Tile pictures, each in a 100 by 90 box standing on its bottom edge

export const WorkerArt = ({ trade }: { trade: Trade }) => <svg viewBox="0 0 80 80" aria-hidden="true"><Bust trade={trade} /></svg>

const Sack = ({ x, y, dark }: { x: number; y: number; dark?: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M3 2c14-3 29-3 43 0 3 7 3 15 0 22-14 3-29 3-43 0C0 17 0 9 3 2Z" fill={dark ? '#b9ad97' : '#d8cdb8'} />
    <path d="M3 2c2 7 2 15 0 22M46 2c-2 7-2 15 0 22" fill="none" stroke="#8f836c" strokeWidth="1.500" />
    <path d="M15 8h19v10H15Z" fill="#2f7f5b" /><path d="M18 13h13" stroke="#fff" strokeWidth="2" />
  </g>
)
export function ItemArt({ item }: { item: Item }) {
  return (
    <svg viewBox="0 0 100 90" aria-hidden="true">
      {item === 'cement' && <><Sack x={0} y={63} dark /><Sack x={50} y={63} /><Sack x={25} y={37} /></>}
      {item === 'steel' && [0, 1, 2, 3, 4, 5, 6].map((i) => (
        <g key={i}><path d={`M${4 + i * 3} ${84 - i * 7}L${88 + i} ${52 - i * 7}`} stroke={i % 2 ? '#8a5340' : '#a7644c'} strokeWidth="6" strokeLinecap="round" /><circle cx={4 + i * 3} cy={84 - i * 7} r="3" fill="#d99a80" /></g>
      ))}
      {item === 'blocks' && [[2, 64], [35, 64], [68, 64], [18, 40], [51, 40], [35, 16]].map(([x, y], i) => (
        <g key={i}><path d={`M${x} ${y}h30v22H${x}Z`} fill="#c3c9c6" /><path d={`M${x} ${y}h30v5H${x}Z`} fill="#dde1df" /><path d={`M${x + 24} ${y}h6v22h-6Z`} fill="#a4ada9" /></g>
      ))}
    </svg>
  )
}
export const ClipboardArt = () => (
  <svg viewBox="0 0 80 90" aria-hidden="true">
    <rect x="8" y="10" width="62" height="78" rx="7" fill="#a8703f" /><rect x="14" y="18" width="50" height="66" rx="3" fill="#fff" />
    <rect x="26" y="4" width="26" height="14" rx="5" fill="#59625e" />
    {[31, 47, 63].map((y, i) => <g key={y}><circle cx="24" cy={y} r="5" fill={i < 2 ? '#2f8f5b' : '#e2e5de'} />{i < 2 && <path d={`M21.500 ${y}l2 2 3.500-4`} fill="none" stroke="#fff" strokeWidth="1.800" />}<path d={`M34 ${y}h${i === 1 ? 17 : 23}`} stroke="#b9c1bc" strokeWidth="4" strokeLinecap="round" /></g>)}
  </svg>
)
export const CashArt = () => (
  <svg viewBox="0 0 100 80" aria-hidden="true">
    <g transform="rotate(-9 50 50)"><rect x="8" y="24" width="82" height="42" rx="5" fill="#5f9f7d" /></g>
    <rect x="10" y="30" width="82" height="42" rx="5" fill="#8ac6a2" /><rect x="15" y="35" width="72" height="32" rx="3" fill="none" stroke="#fff" strokeWidth="1.800" opacity=".8" />
    <circle cx="51" cy="51" r="12" fill="#fff" opacity=".9" /><path d="M46 45h10M46 49.500h10M46 45h4a4.500 4.500 0 0 1 0 9h-4l7 5" fill="none" stroke="#24734a" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

// Site scenes, 360 by 180, ground at 152

const Palm = ({ x, s = 1 }: { x: number; s?: number }) => (
  <g transform={`translate(${x} 152) scale(${s})`}>
    <path d="M-2 0C0-22 1-40 6-58l4 1C6-40 5-22 4 0Z" fill="#8a6a4a" />
    {[-165, -130, -95, -55, -20, 15].map((a) => <path key={a} d="M0 0c10-9 24-9 34 2C24-1 12 2 0 0Z" fill={a % 2 ? '#3f8a55' : '#54a267'} transform={`translate(8 -58) rotate(${a})`} />)}
  </g>
)
const Crane = ({ x }: { x: number }) => (
  <g stroke="#e0a100" fill="none" strokeWidth="2.600" strokeLinejoin="round">
    <path d={`M${x} 152V22M${x + 9} 152V22`} />
    {Array.from({ length: 9 }, (_, i) => <path key={i} strokeWidth="1.600" d={`M${x} ${152 - i * 14}l9-14`} />)}
    <path d={`M${x - 122} 22H${x + 42}M${x - 122} 22l126-12 38 12`} /><path d={`M${x - 92} 22v24`} stroke="#59625e" strokeWidth="1.500" />
    <path d={`M${x + 26} 22h14v11h-14Z`} fill="#59625e" stroke="none" />
  </g>
)
const Mixer = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M6 150l10-20M34 150l-10-20" stroke="#59625e" strokeWidth="3.500" /><circle cx="8" cy="148" r="6" fill="#2c3533" />
    <path d="M4 112l22-10 14 22-14 12-18-4Z" fill="#e8772e" /><path d="M4 112l22-10 3 5-22 11Z" fill="#c65c18" />
  </g>
)
const Pile = ({ x }: { x: number }) => (
  <g>{[[0, 0], [15, 0], [30, 0], [7, -10], [22, -10], [15, -20]].map(([a, b], i) => <path key={i} d={`M${x + a} ${142 + b}h14v9h-14Z`} fill={i % 2 ? '#c9794f' : '#b9683f'} />)}</g>
)
const Lorry = ({ x }: { x: number }) => (
  <g transform={`translate(${x} 118)`}>
    <path d="M0 4h40v24H0Z" fill="#ffcf24" /><path d="M42 10h13l9 10v8H42Z" fill="#2f7fb0" /><path d="M46 13h8l5 7H46Z" fill="#d9edf7" />
    <circle cx="12" cy="30" r="6" fill="#2c3533" /><circle cx="52" cy="30" r="6" fill="#2c3533" />
  </g>
)

const SCENE: Record<Site['kind'], { sky: [string, string]; hill: string; ground: string; back?: ReactNode; front: ReactNode; x: number }> = {
  flats: { sky: ['#8fcbe8', '#e3f3f7'], hill: '#a9cdb0', ground: '#d9b98c', back: <Crane x={268} />, front: <><Palm x={42} s={1.150} /><Palm x={76} s={.8} /><Mixer x={300} /></>, x: 104 },
  school: { sky: ['#ffd9a0', '#fff1d6'], hill: '#c3cf9a', ground: '#cfa678', front: <><Palm x={36} /><Pile x={288} /></>, x: 100 },
  office: { sky: ['#a9c3ef', '#e9effb'], hill: '#9fbfb9', ground: '#c9c3b2', front: <><Lorry x={272} /><Palm x={48} s={.95} /></>, x: 104 },
  shed: { sky: ['#f6b7a0', '#fde9dc'], hill: '#c6b9a4', ground: '#c79a72', front: <><Pile x={40} /><Mixer x={292} /></>, x: 104 },
  clinic: { sky: ['#8ed6cc', '#e2f5f0'], hill: '#8fc4a0', ground: '#bfd19c', front: <><Palm x={44} s={1.100} /><Palm x={312} s={1.200} /><Palm x={286} s={.75} /></>, x: 106 },
}

/** A site as it stands today. The finished part is solid, the rest is a white outline. */
export function Scene({ kind, done }: { kind: Site['kind']; done: number }) {
  const id = useId()
  const s = SCENE[kind]
  const { top, art } = DRAWING[kind]
  const line = 110 - (110 - top) * Math.min(1, done / 100)
  return (
    <svg className="scene" viewBox="0 0 360 180" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={s.sky[0]} /><stop offset=".85" stopColor={s.sky[1]} /></linearGradient>
        <clipPath id={`${id}c`}><rect x="-10" y={line} width="150" height="130" /></clipPath>
      </defs>
      <path d="M-200 -60h760v240h-760Z" fill={`url(#${id}s)`} />
      <circle cx="318" cy="44" r="17" fill="#fff" opacity=".75" />
      <path d="M-200 152V120c60-20 110-34 170-20s80 14 140-6 120-22 180 0 90 14 270 6v52Z" fill={s.hill} />
      <path d="M-200 151h760v40h-760Z" fill={s.ground} />
      {s.back}
      <g transform={`translate(${s.x} 20) scale(1.200)`}>
        <path d="M4 110c18 5 98 5 114 0l8 5H-2Z" opacity=".16" />
        <g className="plan">{art}</g>
        <g className="solid" clipPath={`url(#${id}c)`}>{art}</g>
      </g>
      {s.front}
    </svg>
  )
}
