import type { Trade } from '../domain/data'
import { HAT } from '../domain/data'

/** Side view of a site hard hat. `empty` draws the outline of a missing person. */
export function HatShape({ trade, empty }: { trade: Trade; empty?: boolean }) {
  if (empty) {
    return (
      <g fill="#fff" stroke="#c22d17" strokeWidth="1.8" strokeDasharray="3.2 2.4" strokeLinejoin="round">
        <path d="M4 18.5C4 9 9.5 3 17 3s13 6 13 15.5h3.5v3.5H1.5v-3.5Z" />
      </g>
    )
  }
  return (
    <g>
      <path d="M4 19C4 9 9.5 3 17 3s13 6 13 16Z" fill={HAT[trade]} />
      <path d="M22.5 4.4C27.3 6.6 30 11.700 30 19h-5.500C24.500 13 24 8 22.500 4.400Z" fill="#000" opacity=".2" />
      <path d="M8 15.500c.3-4 1.700-6.900 4-8.700" fill="none" stroke="#fff" strokeWidth="1.900" strokeLinecap="round" opacity=".65" />
      <path d="M14.300 19V3.700c0-1.500 1-2.200 2.700-2.200s2.700.7 2.700 2.200V19Z" fill={HAT[trade]} />
      <path d="M14.300 19V3.700c0-1.500 1-2.200 2.700-2.200s2.700.7 2.700 2.200V19Z" fill="#fff" opacity=".28" />
      <rect x="1" y="18" width="34" height="4.200" rx="2.100" fill={HAT[trade]} />
      <rect x="1" y="20" width="34" height="2.200" rx="1.100" fill="#000" opacity=".28" />
    </g>
  )
}

export const Hat = (p: { trade: Trade; empty?: boolean }) => (
  <svg className="hat" viewBox="0 0 36 24" aria-hidden="true"><HatShape {...p} /></svg>
)
