/* Dates are plain 'YYYY-MM-DD' strings, handled in UTC so no time zone can move a day. */
const at = (iso: string) => new Date(`${iso}T00:00:00Z`)
const iso = (d: Date) => d.toISOString().slice(0, 10)
const DAY = 86400000

export const addDays = (date: string, n: number) => iso(new Date(at(date).getTime() + n * DAY))
export const daysBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / DAY)
/** 0 is Monday. */
export const weekday = (date: string) => (at(date).getUTCDay() + 6) % 7
const say = (date: string, o: Intl.DateTimeFormatOptions) => at(date).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }).replace('Sept ', 'Sep ')
export const shortDate = (date: string, year = false) => say(date, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })
export const longDate = (date: string) => `${say(date, { weekday: 'long' })} ${say(date, { day: 'numeric', month: 'long' })}`
export const dayName = (date: string) => say(date, { weekday: 'short' })
export const monthName = (month: string) => say(`${month}-01`, { month: 'long', year: 'numeric' })
/** Jun 2025 */
export const monthYear = (month: string) => say(`${month}-01`, { month: 'short', year: 'numeric' })
export const monthShort = (month: string) => say(`${month}-01`, { month: 'short' })
export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number)
  return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7)
}
/** Six or fewer full weeks, Monday first. Days outside the month are included so the grid is square. */
export function monthGrid(month: string) {
  const first = `${month}-01`
  const start = addDays(first, -weekday(first))
  const days = daysBetween(start, `${addMonths(month, 1)}-01`)
  return Array.from({ length: Math.ceil(days / 7) * 7 }, (_, i) => addDays(start, i))
}
