import { useId, type ReactNode } from 'react'
import { type Item, type Site, type Trade } from './data'
import { DRAWING } from './Building'
import { Helmet, Person } from './People'

/* Pictures for the home screen. All drawn here, so they load with the app and work offline. */

const DISC: Record<Trade, string> = {
  mason: '#e3e8ec', bar: '#fbdcd3', carpenter: '#d5ecd9', electrician: '#d6e4fa', plumber: '#ecdfd1', helper: '#fdeebd',
}
export function Portrait({ trade }: { trade: Trade }) {
  const id = useId()
  return (
    <svg className="portrait" viewBox="0 0 80 80" aria-hidden="true">
      <clipPath id={id}><circle cx="40" cy="40" r="40" /></clipPath>
      <g clipPath={`url(#${id})`}><path d="M0 0h80v80H0Z" fill={DISC[trade]} /><g transform="translate(-8.500 -1.500) scale(.485)"><Person trade={trade} /></g></g>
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
        <g transform="translate(20 6) scale(.400)"><Person trade="carpenter" /></g><g transform="translate(-18 11) scale(.400)"><Person trade="helper" /></g>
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
    <g transform="translate(8 25) scale(.320)"><Helmet trade="mason" /></g>
  </svg>
)

// Tile pictures, each in a 100 by 90 box standing on its bottom edge

export const WorkerArt = ({ trade }: { trade: Trade }) => <svg viewBox="0 6 200 194" aria-hidden="true"><Person trade={trade} /></svg>

const Sack = ({ x, y, dark }: { x: number; y: number; dark?: boolean }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M3 2.500C7 .5 12 1.500 17 .8c10-1 20-.8 29 1.700 4 6 4 16 .5 22.500-6 2-12 1.200-18 1.700-9 .6-17 .3-25-1.700C-.5 18.500-.5 9 3 2.500Z" fill={dark ? '#c4b496' : '#dccdb0'} />
    <path d="M3.500 25c8 2 16 2.300 25 1.700 6-.5 12 .3 18-1.700 1.500-2.500 2.300-5.500 2.600-8.700C40 21 14 22 .6 16.500 1 19.700 2 22.700 3.500 25Z" fill="#6d5a3a" opacity=".3" />
    <path d="M4 4c8-2 30-2 41 0" fill="none" stroke="#fff" strokeWidth="1.600" strokeLinecap="round" opacity=".55" />
    <path d="M6 2c-2.500 7-2.500 16 0 23M43.500 2c2.500 7 2.500 16 0 23" fill="none" stroke="#7b6a4b" strokeWidth="1.300" strokeDasharray="2 1.500" />
    <path d="M8 8c2 3 2 8 .5 12M41.500 7c-2 3-2 8-.5 12" fill="none" stroke="#8a7753" strokeWidth="1" strokeLinecap="round" opacity=".7" />
    <path d="M13 6.500h24v14H13Z" fill="#1f7350" /><path d="M13 6.500h24v4.500H13Z" fill="#d6402b" />
    <text x="25" y="17.800" textAnchor="middle" fontSize="6.200" fontWeight="800" fill="#fff" letterSpacing=".2">50 kg</text><path d="M17 8.800h16" stroke="#fff" strokeWidth="1.500" opacity=".9" />
  </g>
)
export function ItemArt({ item }: { item: Item }) {
  return (
    <svg viewBox="0 0 100 90" aria-hidden="true">
      {item === 'cement' && <><ellipse cx="50" cy="88.500" rx="50" ry="2.500" fill="#4d3a10" opacity=".25" /><Sack x={0} y={63} dark /><Sack x={50} y={63} /><Sack x={25} y={37} /></>}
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
    <rect x="7" y="10" width="62" height="82" rx="6" fill="#94602f" /><rect x="7" y="10" width="59" height="82" rx="6" fill="#b87d47" />
    <path d="M10 30c0-9 1-14 3-17M63 88V20" fill="none" stroke="#fff" strokeWidth="1.200" opacity=".3" />
    <path d="M14 19h45v71H14Z" fill="#5f3d1c" opacity=".35" /><path d="M13 17h45v73H13Z" fill="#fff" /><path d="M58 17v73h-5c2-24 2-48 0-73Z" fill="#dfe5e8" />
    <path d="M22 9h27l4 8v5H18v-5Z" fill="#7d898f" /><path d="M22 9h27l1.500 3h-30Z" fill="#c9d2d6" /><circle cx="35.500" cy="8" r="5.500" fill="#939fa5" /><circle cx="35.500" cy="8" r="2.300" fill="#4d575c" /><path d="M18 20h35v2H18Z" fill="#4d575c" />
    <path d="M18 28h22" stroke="#1a6694" strokeWidth="3" strokeLinecap="round" />
    {[38, 50, 62, 74].map((y, i) => (
      <g key={y}>
        <rect x="17" y={y - 4} width="8" height="8" rx="1.800" fill={i < 3 ? '#24895a' : '#fff'} stroke={i < 3 ? '#24895a' : '#9aa5a0'} strokeWidth="1.200" />
        {i < 3 && <path d={`M18.800 ${y}l1.900 2 3.200-4`} fill="none" stroke="#fff" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" />}
        <path d={`M29 ${y - 1.500}h${[20, 16, 22, 14][i]}`} stroke="#6f7c78" strokeWidth="1.800" strokeLinecap="round" /><path d={`M29 ${y + 2.500}h${[12, 14, 10, 9][i]}`} stroke="#c3ccc8" strokeWidth="1.500" strokeLinecap="round" />
      </g>
    ))}
    <g transform="rotate(24 62 60)"><path d="M59 26h7v42h-7Z" fill="#1d5f8c" /><path d="M59 26h2.300v42H59Z" fill="#5fa3cd" /><path d="M59 24c0-3 7-3 7 0v5h-7Z" fill="#123f5e" /><path d="M59 68h7l-3.500 9Z" fill="#e7c79a" /><path d="M61.500 74h2l-1 3Z" fill="#17211f" /></g>
  </svg>
)
export const TruckArt = () => (
  <svg viewBox="0 0 100 70" aria-hidden="true">
    <ellipse cx="50" cy="66" rx="48" ry="3" fill="#4d3a10" opacity=".25" />
    <path d="M3 14c0-2 1-3 3-3h55v42H3Z" fill="#f4b81a" /><path d="M3 14c0-2 1-3 3-3h55v6H3Z" fill="#ffd95c" /><path d="M14 17v36M26 17v36M38 17v36M50 17v36" stroke="#b9820a" strokeWidth="1.800" opacity=".6" />
    <path d="M63 22h17c3 0 5 1 7 4l9 13c1 1 1 2 1 4v10H63Z" fill="#1f74a8" /><path d="M63 22h17c3 0 5 1 7 4l1 2H63Z" fill="#4b9fd0" /><path d="M69 27h11c2 0 3 .5 4 2l6 10H69Z" fill="#dff0f8" /><path d="M72 27l-3 7v-7ZM80 27l-7 12h5l5-10Z" fill="#fff" opacity=".7" />
    <path d="M92 44h5v5h-5Z" fill="#ffe9a0" /><path d="M1 53h97v5H1Z" fill="#26343b" />
    {[18, 47, 81].map((x) => <g key={x}><circle cx={x} cy="58" r="8.500" fill="#1b2529" /><circle cx={x} cy="58" r="4.200" fill="#aab6bb" /><circle cx={x} cy="58" r="1.500" fill="#4a565b" /></g>)}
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
