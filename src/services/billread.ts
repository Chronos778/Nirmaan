import { addDays } from '../domain/dates'

/** What was read off a bill photo. Anything not readable is left out, for the person to type. */
export interface ReadBill { amount?: number; what?: string; date?: string }

/** The reader's answer is a guess by a machine, so only what the form could take is kept. */
export function cleanBill(raw: unknown, today: string): ReadBill {
  const { amount, what, date } = (raw ?? {}) as Record<string, unknown>
  const out: ReadBill = {}
  const rupees = Math.round(Number(String(amount ?? '').replace(/,/g, '')))
  if (rupees > 0 && rupees <= 999_999_999) out.amount = rupees
  const text = typeof what === 'string' ? what.trim().slice(0, 40) : ''
  if (text.length >= 2) out.what = text
  if (typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && date >= today && date <= addDays(today, 90)) {
    const parsed = new Date(`${date}T00:00:00Z`)
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date) out.date = date
  }
  return out
}
