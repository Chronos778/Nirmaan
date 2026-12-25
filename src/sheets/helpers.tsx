// Shared form inputs and small formatting helpers used across sheet dialogs.
import { type Item, type Site } from '../data'
import * as ops from '../ops'

/** Filters sites that track the given material item. */
const stocking = (state: ops.State, item: Item) => ops.sites(state).filter((s) => s.stock[item]).map((s) => s.id)

/** Formats today's latest attendance sender for a site. */
/** Who marked a site today: the latest change here, or whoever sent it this morning. */
function sent(state: ops.Entry[], s: Site) {
  const last = state.findLast((a) => a.reported === s.id)
  if (last) return `Marked by ${last.by}, ${time(last.at)}`
  return !s.attendance ? 'Not sent yet' : s.attendance.by ? `Sent by ${s.attendance.by}, ${s.attendance.at}` : 'New site today'
}
const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

/** Numeric rupee or quantity input that strips non-digits and formats Indian commas. */
export function Digits({ id, label, value, set, most = 9, big }: { id: string; label: string; value: number; set: (n: number) => void; most?: number; big?: boolean }) {
  return (
    <label className={`field ${big ? 'big' : ''}`}><span>{label}</span>
      <input id={id} inputMode="numeric" placeholder="0" autoComplete="off" value={value ? value.toLocaleString('en-IN') : ''} onChange={(e) => set(Number(e.target.value.replace(/\D/g, '').slice(0, most)))} />
    </label>
  )
}

export { stocking, sent, time }
