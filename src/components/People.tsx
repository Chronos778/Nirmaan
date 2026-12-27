import { useId, type ReactNode } from 'react'
import { HAT, type Trade } from '../domain/data'

/*
 * One character per trade, drawn in a 200 by 200 box and cropped at the chest.
 * Light comes from the upper left. Shadows are laid over the base colour, so skin, cloth and helmet all shade alike.
 */

interface Skin { base: string; shade: string; light: string; lip: string }
const SKIN: Record<'deep' | 'brown' | 'tan' | 'wheat', Skin> = {
  deep: { base: '#7d4c31', shade: '#4d2a1b', light: '#a26b49', lip: '#6b3129' },
  brown: { base: '#9c6440', shade: '#643a22', light: '#c0875d', lip: '#83402f' },
  tan: { base: '#b57c50', shade: '#7c4c2c', light: '#d8a274', lip: '#9a4c3c' },
  wheat: { base: '#c68f62', shade: '#8e5c38', light: '#e6b88b', lip: '#b0564c' },
}

interface Look {
  skin: Skin
  hair: string
  shirt: string
  vest: [body: string, trim: string]
  /** Width of the face against the standard one. */
  wide: number
  mouth: 'closed' | 'smile'
  behind?: ReactNode
  /** Drawn on the skin, under nose and mouth. */
  skinMarks?: (hair: string, skin: Skin) => ReactNode
  face?: (hair: string, skin: Skin) => ReactNode
  /** How strongly smile lines show. */
  lines: number
  front?: ReactNode
}

const ORANGE: [string, string] = ['#f4741c', '#d9e34a']
const LIME: [string, string] = ['#cfdc2f', '#f08a24']

const HEAD = 'M64 74C62 95 64 110 71 122c7 12 17 21 29 21s22-9 29-21c7-12 9-27 7-48Z'
const Flip = ({ children }: { children: ReactNode }) => <><g>{children}</g><g transform="matrix(-1 0 0 1 200 0)">{children}</g></>

const Moustache = ({ hair, grey }: { hair: string; grey?: boolean }) => (
  <g>
    <path d="M100 118.500c-6-4.500-17-2-23 8 6 1.500 9-.5 13-1.800 4-1.200 7-1 10 .8 3-1.800 6-2 10-.8 4 1.300 7 3.300 13 1.800-6-10-17-12.500-23-8Z" fill={hair} />
    <path d="M98 119.500c-5-2-12-1-17 5M102 119.500c5-2 12-1 17 5M97 122c-4-1-8 0-12 2M103 122c4-1 8 0 12 2" fill="none" stroke={grey ? '#d9d4cb' : '#6b5146'} strokeWidth="1" strokeLinecap="round" opacity=".75" />
  </g>
)
const Beard = ({ hair }: { hair: string }) => (
  <g>
    <path fillRule="evenodd" d="M63.500 92c3 5 5 13 9 18 4 4 8 3 13 5 5-1.500 10-1 14.500 1 4.500-2 9.500-2.500 14.500-1 5-2 9-1 13-5 4-5 6-13 9-18 1 14-1 26-7 36-7 12-17 19-29.500 19S77.500 140 70.500 128c-6-10-8-22-7-36Z M86 122.500c3 8.500 25 8.500 28 0-7-2.500-21-2.500-28 0Z" fill={hair} />
    <path d="M72 122c3 7 7 12 12 16M80 126c2 6 5 10 9 14M100 134v10M92 133c1 4 2 7 4 10M120 126c-2 6-5 10-9 14M128 122c-3 7-7 12-12 16M108 133c-1 4-2 7-4 10" fill="none" stroke="#6b5146" strokeWidth="1.100" strokeLinecap="round" opacity=".6" />
  </g>
)

/** Ribbed steel bars, standing behind the shoulder. */
const Rebar = (
  <g strokeLinecap="round">
    {[[150, 205, 176, 14], [161, 205, 187, 26], [172, 205, 197, 8]].map(([a, b, c, d], i) => (
      <g key={i}>
        <path d={`M${a} ${b}L${c} ${d}`} stroke="#6e4335" strokeWidth="8" /><path d={`M${a - 1.500} ${b}L${c - 1.500} ${d}`} stroke="#a5705c" strokeWidth="3" />
        <path d={`M${a} ${b}L${c} ${d}`} stroke="#452518" strokeWidth="8" strokeDasharray="1.600 5.500" strokeLinecap="butt" opacity=".65" />
      </g>
    ))}
  </g>
)
const Glove = (
  <g>
    <path d="M134 176c4-10 12-15 22-15l24 4c6 1 9 5 8 10l-5 31h-44c-6-9-8-19-5-30Z" fill="#c99a55" />
    <path d="M139 172c12-3 30-2 46 3M137 182c14-3 30-1 47 3M138 192c14-2 28-1 44 3" fill="none" stroke="#8d642c" strokeWidth="2.200" strokeLinecap="round" />
    <path d="M137 171c6-7 14-9 24-8" fill="none" stroke="#ecc88d" strokeWidth="2.500" strokeLinecap="round" opacity=".8" />
  </g>
)
const Plank = (
  <g>
    <path d="M150 205L172 6l24 3-22 196Z" fill="#c8935a" /><path d="M150 205L172 6l6 .800L156 205Z" fill="#e3b680" />
    <path d="M164 190c3-30 7-60 10-92M172 190c4-34 6-60 10-100M181 78c1-20 4-40 6-62M176 80c1-18 3-34 5-52" fill="none" stroke="#925f31" strokeWidth="1.500" opacity=".7" />
    <ellipse cx="177" cy="86" rx="3.500" ry="6" fill="none" stroke="#925f31" strokeWidth="1.500" transform="rotate(7 177 86)" />
  </g>
)
const Pencil = (
  <g transform="rotate(-14 140 92)"><path d="M126 88h34v5.500h-34Z" fill="#d6402b" /><path d="M126 88h34v2h-34Z" fill="#f0735d" /><path d="M160 88l8 2.800-8 2.700Z" fill="#ecc89a" /><path d="M165 89.800l3 1-3 1Z" fill="#221a16" /></g>
)
const Cable = (
  <g fill="none" strokeLinecap="round">
    {[0, 1, 2, 3].map((i) => <ellipse key={i} cx={163 - i * 2.500} cy={176 + i * 3} rx={25 - i * 1.500} ry={38 - i * 2} stroke={i % 2 ? '#1d2427' : '#38434a'} strokeWidth="5.500" transform="rotate(18 160 176)" />)}
    <path d="M143 150c-6 10-9 22-8 36" stroke="#7b8991" strokeWidth="1.500" opacity=".8" /><path d="M150 168l28 9" stroke="#f0b41c" strokeWidth="6" />
  </g>
)
const Glasses = (
  <g>
    <path d="M64 97l8 3M136 97l-8 3" stroke="#20282c" strokeWidth="3" />
    <path d="M70 95c8-3 20-3 27 1h6c7-4 19-4 27-1 1 9-1 18-8 19-9 1-16-2-19-11-1-2-5-2-6 0-3 9-10 12-19 11-7-1-9-10-8-19Z" fill="#cfeaf5" opacity=".16" />
    <path d="M70 95c8-3 20-3 27 1h6c7-4 19-4 27-1 1 9-1 18-8 19-9 1-16-2-19-11-1-2-5-2-6 0-3 9-10 12-19 11-7-1-9-10-8-19Z" fill="none" stroke="#20282c" strokeWidth="2.400" />
    <path d="M76 98l9 0-7 11ZM109 98l6 0-6 9Z" fill="#fff" opacity=".45" />
  </g>
)
const Wrench = (
  <g transform="rotate(14 172 100)">
    <path d="M160 206V72h15v134Z" fill="#c4321f" /><path d="M160 206V72h5v134Z" fill="#e8604b" />
    <path d="M155 74V46c0-14 9-22 24-22l9 2v12l-13 1c-4 0-6 2-6 6v29Z" fill="#8a969c" /><path d="M155 74V46c0-14 9-22 24-22l4 1c-14 1-21 8-21 21v28Z" fill="#bcc7cc" />
    <path d="M172 58l18-3v11l-18 5Z" fill="#6d787e" /><path d="M175 39v3M179 39v3M183 38v3M177 57v3M182 56v3M187 55v3" stroke="#3b4347" strokeWidth="1.500" />
    <path d="M153 78h24v11h-24Z" fill="#525c61" /><path d="M157 78v11M161 78v11M165 78v11M169 78v11M173 78v11" stroke="#8f9a9f" strokeWidth="1.300" />
  </g>
)
/** Checked cotton towel worn round the neck. */
const Gamcha = (id: string) => (
  <g>
    <pattern id={`${id}g`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0h9v9H0Z" fill="#f3e9dc" /><path d="M0 0h4v9H0Z" fill="#b8322c" opacity=".62" /><path d="M0 0h9v4H0Z" fill="#b8322c" opacity=".62" /></pattern>
    <path d="M71 143c-8 6-12 14-9 20 12 12 26 18 39 18s27-7 38-18c3-7-1-14-9-20-7 12-17 18-30 18s-23-6-29-18Z" fill={`url(#${id}g)`} />
    <path d="M92 176c-5 8-7 18-6 30h22c2-11 0-21-4-29Z" fill={`url(#${id}g)`} />
    <path d="M66 160c10 9 22 14 35 14s26-5 34-14M71 150c8 10 18 16 30 16s21-5 28-15M97 180c-2 8-3 17-3 26" fill="none" stroke="#6f1c18" strokeWidth="1.600" opacity=".45" />
  </g>
)

const Plait = (
  <g>
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <g key={i} transform={`translate(${139 + i * 1.500} ${130 + i * 12.500}) scale(${1 - i * .040})`}>
        <path d="M-9 0c2-6 8-7 11-2 4 5 3 12-3 15-6-2-10-7-8-13Z" fill="#1a110f" /><path d="M10 1c-1-6-7-7-10-2-4 5-4 11 1 14 6-1 10-6 9-12Z" fill="#2b1c17" />
        <path d="M-5 0c3 2 4 6 3 10M6 1c-2 2-4 5-4 9" fill="none" stroke="#5a4036" strokeWidth="1.200" strokeLinecap="round" opacity=".8" />
      </g>
    ))}
  </g>
)

const LOOK: Record<Trade, Look> = {
  mason: {
    skin: SKIN.brown, hair: '#8b857d', shirt: '#5b7a94', vest: ORANGE, wide: 1, mouth: 'closed', lines: .6,
    face: (hair, skin) => <>
      <Flip><path d="M69 104c-3 1-5 3-6 5M70 108c-2 1-3 3-4 5M82 117c-4 3-6 8-6 13" fill="none" stroke={skin.shade} strokeWidth="1.500" strokeLinecap="round" opacity=".7" /></Flip>
      <Moustache hair={hair} grey />
    </>,
  },
  bar: {
    skin: SKIN.tan, hair: '#1f1512', shirt: '#39474f', vest: LIME, wide: 1.040, mouth: 'smile',
    behind: Rebar, lines: .25, face: (hair) => <Beard hair={hair} />, front: Glove,
  },
  carpenter: {
    skin: SKIN.wheat, hair: '#2a1a13', shirt: '#8c4f38', vest: ORANGE, wide: .950, mouth: 'smile',
    behind: Plank, lines: .28, skinMarks: (hair) => <path d="M70 118c6 15 17 24 30 24s24-9 30-24c-5 5-9 4-14 1-5-4-9-4-16-3-7-1-11-1-16 3-5 3-9 4-14-1Z" fill={hair} opacity=".15" />, front: Pencil,
  },
  electrician: {
    skin: SKIN.brown, hair: '#1b1311', shirt: '#28486f', vest: LIME, wide: .980, mouth: 'closed', lines: .4,
    face: (hair) => <><Moustache hair={hair} />{Glasses}</>, front: Cable,
  },
  plumber: {
    skin: SKIN.deep, hair: '#15100e', shirt: '#4f7a70', vest: ORANGE, wide: 1, mouth: 'smile',
    behind: Wrench, lines: .35, face: (hair) => <path d="M92 137c3 6 13 6 16 0-1 7-4 10-8 10s-7-3-8-10Z" fill={hair} opacity=".85" />,
  },
  helper: {
    skin: SKIN.tan, hair: '#1a110f', shirt: '#a63a63', vest: LIME, wide: .930, mouth: 'smile',
    lines: .14, behind: <path d="M61 76c-6 18-7 38-1 54h80c6-16 5-36-1-54Z" fill="#1a110f" />,
    face: () => <>
      <circle cx="100" cy="91" r="2.300" fill="#b3202a" />
      <circle cx="108.500" cy="115" r="1.500" fill="#f7d36a" />
    </>,
    skinMarks: () => <Flip><ellipse cx="79" cy="115" rx="9" ry="5.500" fill="#d4574f" opacity=".2" /></Flip>,
    front: <>{Plait}<Flip><path d="M61 113v5" stroke="#d9a520" strokeWidth="1.600" /><path d="M61 118c-4 3-5 8-3 11 2 2 5 2 6 0 2-3 1-8-3-11Z" fill="#f0c040" /><circle cx="60" cy="125" r="1.400" fill="#b3202a" /></Flip></>,
  },
}

/** Site helmet from the front. */
export function Helmet({ trade }: { trade: Trade }) {
  const id = useId()
  const tint = HAT[trade]
  return (
    <g strokeLinejoin="round">
      <defs>
        <clipPath id={`${id}t`}><path d="M49 80C46 40 68 13 100 13s54 27 51 67Z" /></clipPath>
        <linearGradient id={`${id}d`} x1=".15" y1="0" x2=".9" y2="1"><stop stopColor="#fff" stopOpacity=".42" /><stop offset=".42" stopColor="#fff" stopOpacity="0" /><stop offset=".55" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".42" /></linearGradient>
      </defs>
      <path d="M49 80C46 40 68 13 100 13s54 27 51 67Z" fill={tint} />
      <g clipPath={`url(#${id}t)`}>
        <path d="M49 80C46 40 68 13 100 13s54 27 51 67Z" fill={`url(#${id}d)`} />
        <path d="M88 10c-3 20-4 46-4 72h32c0-26-1-52-4-72Z" fill={tint} /><path d="M88 10c-3 20-4 46-4 72h32c0-26-1-52-4-72Z" fill="#fff" opacity=".2" />
        <path d="M112 10c3 20 4 46 4 72h5c0-28-2-52-6-72Z" fill="#000" opacity=".24" /><path d="M88 10c-3 20-4 46-4 72h-2.500c0-28 1-52 4.500-72Z" fill="#fff" opacity=".45" />
        <path d="M70 26c-6 14-8 32-8 54M130 26c6 14 8 32 8 54" fill="none" stroke="#000" strokeWidth="2.200" opacity=".2" /><path d="M72.500 26c-6 14-8 32-8 54" fill="none" stroke="#fff" strokeWidth="1.800" opacity=".4" />
        <path d="M58 60c1-15 7-26 16-33-4 10-7 21-8 34-1 6-8 6-8-1Z" fill="#fff" opacity=".5" />
        <path d="M126 45h8M126.500 50h8M127 55h8" stroke="#000" strokeWidth="2" strokeLinecap="round" opacity=".32" />
      </g>
      <path d="M90 47h20v13c0 6-5 9-10 11-5-2-10-5-10-11Z" fill="#fff" opacity=".93" /><path d="M95.500 62V52l9 10V52" fill="none" stroke="#1a6694" strokeWidth="2.800" strokeLinecap="round" />
      <path d="M41 82c10-9 34-13 59-13s49 4 59 13c4 4 2 9-4 9-15-7-34-9-55-9s-40 2-55 9c-6 0-8-5-4-9Z" fill={tint} />
      <path d="M41 82c10-9 34-13 59-13s49 4 59 13c-14-6-35-8-59-8s-45 2-59 8Z" fill="#fff" opacity=".4" />
      <path d="M45 91c15-7 34-9 55-9s40 2 55 9c3 0 5-1.500 5.500-3.500C146 81 124 78.500 100 78.500S54 81 39.500 87.500C40 89.500 42 91 45 91Z" fill="#000" opacity=".3" />
    </g>
  )
}

export function Person({ trade }: { trade: Trade }) {
  const id = useId()
  const { skin, hair, shirt, vest, wide, mouth, behind, skinMarks, face, front, lines } = LOOK[trade]
  const woman = trade === 'helper'
  return (
    <g strokeLinejoin="round">
      <defs>
        <clipPath id={`${id}h`}><path d={HEAD} /></clipPath>
        <clipPath id={`${id}e`}><path d="M74.500 102c4-5 14.500-5.500 19.500 .5-4.500 4.500-15 4.500-19.500-.5Z" /></clipPath>
        <clipPath id={`${id}v`}><path d="M58 158c-9 4-17 6-20 10 3 13 3 25 2 40h57l1-24c-16-6-29-14-40-26ZM142 158c9 4 17 6 20 10-3 13-3 25-2 40h-57l-1-24c16-6 29-14 40-26Z" /></clipPath>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fbfcfc" /><stop offset=".5" stopColor="#c9d0d3" /><stop offset="1" stopColor="#eef1f2" /></linearGradient>
      </defs>
      {behind}

      {/* Neck and shirt */}
      <path d="M80 120v31c4 14 36 14 40 0v-31Z" fill={skin.base} />
      <path d="M80 120v29c10 8 30 8 40-2v-27Z" fill={skin.shade} opacity=".88" />
      <path d="M86 152c4 5 9 7 14 7" fill="none" stroke={skin.light} strokeWidth="2" strokeLinecap="round" opacity=".35" />
      <path d="M6 208c1-28 13-38 42-45 13-3 24-8 30-15 9 13 35 13 44 0 6 7 17 12 30 15 29 7 41 17 42 45Z" fill={shirt} />
      <path d="M122 148c6 7 17 12 30 15 29 7 41 17 42 45h-44c0-22-10-42-28-60Z" fill="#000" opacity=".17" />
      <path d="M20 206c1-13 5-22 12-29M30 206c0-8 1-14 4-20M180 206c-1-13-5-22-12-29M170 206c0-8-1-14-4-20" fill="none" stroke="#000" strokeWidth="2.200" strokeLinecap="round" opacity=".24" />
      <path d="M12 190c4-11 13-17 26-21" fill="none" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" opacity=".28" />
      <path d="M85 158c9 6 21 6 30 0l-15 26Z" fill={woman ? shirt : '#eef0ee'} /><path d="M100 164l15-6-15 26Z" fill="#000" opacity=".12" />

      {/* Vest with reflective tape */}
      <g clipPath={`url(#${id}v)`}>
        <path d="M30 150h140v60H30Z" fill={vest[0]} />
        <path d="M118 150h60v60h-60Z" fill="#000" opacity=".13" /><path d="M36 168c6-4 14-6 21-10l8 7c-9 5-19 8-28 12Z" fill="#fff" opacity=".3" />
        {[['M50 156l17-3 7 56H56Z', 'M53.500 156l10-2 6.500 55H59.500Z'], ['M150 156l-17-3-7 56h18Z', 'M146.500 156l-10-2-6.500 55h10.500Z'], ['M30 185h140v17H30Z', 'M30 188.500h140v10H30Z']].map(([a, b]) => <g key={a}><path d={a} fill={vest[1]} /><path d={b} fill={`url(#${id}s)`} /></g>)}
        <path d="M52 186l8 14M66 186l8 14M80 186l8 14M118 186l8 14M132 186l8 14M146 186l8 14" stroke="#fff" strokeWidth="2" opacity=".55" />
        <path d="M44 172c5 8 5 20 3 34M154 170c-4 10-4 22-2 36" fill="none" stroke="#000" strokeWidth="2.500" opacity=".16" />
      </g>
      <path d="M58 158c11 12 24 20 39.500 26l-.5 24M142 158c-11 12-24 20-39.500 26l.5 24" fill="none" stroke="#000" strokeWidth="1.700" opacity=".32" />
      {!woman && <Flip><path d="M78 147c-7 4-11 8-13 14 8 8 15 13 24 17l9-13c-9-4-16-10-20-18Z" fill={shirt} /><path d="M78 147c-7 4-11 8-13 14 8 8 15 13 24 17l9-13" fill="none" stroke="#000" strokeWidth="1.500" opacity=".3" /><path d="M77 150c-5 3-8 6-9 10" fill="none" stroke="#fff" strokeWidth="1.800" opacity=".35" /></Flip>}
      {trade === 'mason' && Gamcha(id)}

      {/* Head */}
      <g transform={`translate(${100 - 100 * wide} 0) scale(${wide} 1)`}>
        <Flip>
          <path d="M66 90c-8-5-13 0-12 9 1 9 6 17 13 16Z" fill={skin.base} /><path d="M64 95c-4-2-6 0-5.500 5 .5 5 3 9 6 9" fill="none" stroke={skin.shade} strokeWidth="2" strokeLinecap="round" opacity=".75" />
        </Flip>
        <path d={HEAD} fill={skin.base} />
        <g clipPath={`url(#${id}h)`}>
          <path d="M118 68c9 22 8 50-10 78h34V68Z" fill={skin.shade} opacity=".4" />
          <path d="M129 68c4 22 0 46-14 74h30V68Z" fill={skin.shade} opacity=".35" />
          <path d="M66 126c9 12 20 14 34 14s25-2 34-14v22H66Z" fill={skin.shade} opacity=".34" />
          <path d="M58 66h84v26c-22-9-62-9-84 0Z" fill={skin.shade} opacity=".62" />
          <ellipse cx="78" cy="113" rx="9.500" ry="6" fill={skin.light} opacity=".42" transform="rotate(-18 78 113)" />
          <path d="M92 138c4-3 11-3 15 0-3 4-12 4-15 0Z" fill={skin.light} opacity=".4" />
          <Flip><path d={woman ? 'M60 70h13c-3 10-6 18-8 30l-6-2Z' : 'M60 70h9c-1 12-1 22-2 34l-6-6Z'} fill={hair} /></Flip>
        </g>

        {skinMarks?.(hair, skin)}

        {/* Nose */}
        <path d="M103 95c1 8 4 13 8 18 2 4-1 7-5 6-2 1-4 1.500-6 1.500Z" fill={skin.shade} opacity=".45" />
        <path d="M97 95c0 7-1.500 13-2.500 18 0 3 5 3 6 0 .5-6 .5-12-.5-18Z" fill={skin.light} opacity=".7" />
        <path d="M91.500 113c-3 4 0 7 4 6 3 2 7 2 10 0 4 1 7-2 4-6" fill="none" stroke={skin.shade} strokeWidth="2" strokeLinecap="round" />
        <path d="M94.500 118c1-1.500 3-1.500 4 0M102 118c1-1.500 3-1.500 4 0" fill="none" stroke="#2a120b" strokeWidth="2" strokeLinecap="round" opacity=".7" />

        {/* Mouth */}
        {mouth === 'smile' ? <>
          <path d="M85 124c9 3 21 3 30 0-2 8-8 11.500-15 11.500S87 132 85 124Z" fill="#4a1712" />
          <path d="M87 125c9 2.300 17 2.300 26 0-1 3-2.500 4.500-4 5-6 1.200-12 1.200-18 0-1.500-.5-3-2-4-5Z" fill="#fbf6ee" />
          <path d="M84 124c5-2.500 11-4 16-2 5-2 11-.5 16 2-9 2.600-23 2.600-32 0Z" fill={skin.lip} /><path d="M90 133c6 4 14 4 20 0-3 5-17 5-20 0Z" fill={skin.lip} />
        </> : <>
          <path d="M86 127c5-3 10-3.500 14-1.500 4-2 9-1.500 14 1.500-4 6-24 6-28 0Z" fill={skin.lip} /><path d="M85 126.500c5 2.500 10 3 15 3s10-.5 15-3" fill="none" stroke="#3a1610" strokeWidth="1.700" strokeLinecap="round" />
          <path d="M94 131.500c4 1 8 1 12 0" stroke={skin.light} strokeWidth="1.500" strokeLinecap="round" opacity=".6" />
        </>}
        <Flip><path d="M85 114c-5 3-7 7-7.500 12" fill="none" stroke={skin.shade} strokeWidth="1.700" strokeLinecap="round" opacity={lines} /></Flip>

        {/* Eyes and brows */}
        <Flip>
          <path d="M72 101c2-8 19-9 24 1-5 7-20 7-24-1Z" fill={skin.shade} opacity=".38" />
          <path d="M74.500 102c4-5 14.500-5.500 19.500 .5-4.500 4.500-15 4.500-19.500-.5Z" fill="#f4ebe2" />
          <g clipPath={`url(#${id}e)`}><circle cx="85.300" cy="101" r="4.700" fill="#4a2a18" /><circle cx="85.300" cy="101" r="2.500" fill="#120907" /><path d="M72 95h26v4c-6-2-18-2-26 1Z" fill="#2a130b" opacity=".35" /></g>
          <path d="M73.500 102.500c4-6.500 16-7 21 .3" fill="none" stroke="#1d0f0a" strokeWidth={woman ? 3 : 2.200} strokeLinecap="round" />
          {woman && <path d="M73.500 102.500l-4-2.500" stroke="#1d0f0a" strokeWidth="2.200" strokeLinecap="round" />}
          <path d="M77 108.500c4 2 10 2 14-.5" fill="none" stroke={skin.shade} strokeWidth="1.300" strokeLinecap="round" opacity={lines} />
          <path d={woman ? 'M72 93.500c6-5 14-6 21-3l-.5 2.500c-7-2-14-1.500-20.500.5Z' : 'M70.500 94c5-6.500 16-8 23.500-3.500l-.5 4.500c-7-3-15-3-23-1Z'} fill={hair} />
        </Flip>
        <circle cx="83.700" cy="100" r="1.300" fill="#fff" /><circle cx="113.200" cy="100" r="1.300" fill="#fff" />
        {face?.(hair, skin)}
      </g>

      {/* Chin strap and helmet */}
      <Flip><path d="M61 84c2 14 4 25 9 36" fill="none" stroke="#20282b" strokeWidth="2.600" opacity=".85" /></Flip>
      <g transform="translate(5 5) scale(.950)"><Helmet trade={trade} /></g>
      {front}
    </g>
  )
}
