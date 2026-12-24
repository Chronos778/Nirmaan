const PATHS = {
  search: 'M10.500 4a6.500 6.500 0 1 1 0 13 6.500 6.500 0 0 1 0-13ZM15.500 15.500 20 20',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M14.500 5.500 8 12l6.500 6.500',
  next: 'M9.500 5.500 16 12l-6.500 6.500',
  person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8ZM4.500 20.500c.5-4 3.300-6 7.500-6s7 2 7.500 6',
  truck: 'M2.500 6.500h11.500v10H2.500ZM14 10h4l3.500 3.500v3H14M7 16.500a2 2 0 1 0 .01 0M17.500 16.500a2 2 0 1 0 .01 0',
  check: 'M4 12.500l5 5L20 6.500',
  roll: 'M9 6h11M9 12h11M9 18h6M4 6l1 1 1.500-2M4 12l1 1 1.500-2M4 18l1 1 1.500-2',
  rise: 'M4 20h16M7 20v-5M12 20V10M17 20V4',
  rupee: 'M7 4.500h10M7 9h10M7 4.500h3.500a4.500 4.500 0 0 1 0 9H7l7 6.500',
} as const
export type IconName = keyof typeof PATHS
export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
)
