import { createClient, FunctionsHttpError } from '@supabase/supabase-js'
import type { Dataset, SiteId } from '../domain/data'
import type { Entry } from '../domain/ops'

/*
 * The connection to Supabase. The address and this key are meant to be public: what someone may read or change is
 * decided by the database, from who they are signed in as.
 */
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://aovylmesfaftooiypmpk.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_tpjZbTIU2EHhF1Xm3yXPkQ_1xetMNcW'
export const cloud = createClient(URL, KEY, { auth: { storageKey: 'nirmaan-session' } })

export type Role = 'owner' | 'manager' | 'supervisor'
export interface Me { id: string; name: string; role: Role; sites: SiteId[] }
export interface Book { company: { id: string; name: string }; me: Me; day: string; today: string; version: number; edition: number; records: Dataset; list: Entry[] }
export interface Refused { id: string; label: string; why: string }
export interface Saved { version: number; edition: number; list: Entry[]; refused: Refused[] }
export interface Invited { company: string; name: string; role: Role; sites: string[] }

/** Something the server said no to, as a short code. `offline` means it never answered. */
export class Problem extends Error {
  constructor(readonly code: string) { super(code) }
}
const SAID: Record<string, string> = {
  offline: 'No connection. Check your internet and try again.',
  invalid_credentials: "That email and password don't match. Check both and try again.",
  email_not_confirmed: 'Confirm your email first. Open the link we sent you, then sign in.',
  email_exists: 'This email already has an account. Sign in with it, then enter the code.',
  user_already_exists: 'This email already has an account. Sign in instead.',
  weak_password: 'Use a longer password, at least 8 characters.',
  same_password: 'That is already your password. Choose a different one.',
  bad_email: 'Check the email address.',
  email_address_invalid: 'Check the email address.',
  email_address_not_authorized: "We can't send email to this address yet. Ask whoever runs the app to finish its email setup.",
  bad_name: 'Enter your name, 2 to 40 letters.',
  bad_code: "This code doesn't work. It may be mistyped, already used or older than a week. Ask for a new one.",
  already_in_a_company: 'You already belong to a company. Reload to open it.',
  email_not_sent: "We couldn't send the email, so nothing was changed. Try again in a few minutes.",
  over_email_send_rate_limit: 'Too many emails were sent. Wait an hour and try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
  too_many_invites: 'There are 50 codes waiting. Cancel some first.',
  day_closed: 'That day is closed.',
  name_mismatch: 'Type the company name exactly as shown.',
  not_past: 'Only earlier days can be changed here. Mark today on the worker.',
  bad_records: "That couldn't be saved. Reload and try again.",
}
export const explain = (e: unknown) => (e instanceof Problem && SAID[e.code]) || 'Something went wrong on our side. Try again in a minute.'

const OFFLINE = /fetch|network|timed? ?out|abort|load failed/i
export function problem(e: { message?: string; code?: string; status?: number; name?: string }): Problem {
  // The sign-in library gives a server fault the same name as a lost connection; only a fault has a status.
  if (e.name === 'AuthRetryableFetchError' && e.status) return new Problem(/sending .*e?mail/i.test(e.message ?? '') ? 'email_not_sent' : 'server')
  if (e.name === 'AuthRetryableFetchError' || e.name === 'FunctionsFetchError' || e.name === 'AbortError' || e.name === 'TimeoutError' || (!e.code && OFFLINE.test(e.message ?? ''))) return new Problem('offline')
  if (e.message && /^[a-z_]+$/.test(e.message)) return new Problem(e.message)
  return new Problem(e.code || 'server')
}

export async function call<T = void>(name: string, args: object = {}): Promise<T> {
  const { data, error } = await cloud.rpc(name, args).abortSignal(AbortSignal.timeout(12_000))
  if (error) throw problem(error)
  return data as T
}
export async function server<T>(name: string, body: object = {}): Promise<T> {
  const { data, error } = await cloud.functions.invoke(name, { body })
  if (error instanceof FunctionsHttpError) throw new Problem((await error.context.json().catch(() => null))?.error ?? 'server')
  if (error) throw problem(error)
  return data as T
}
/** Runs an auth call and turns what went wrong into a Problem. */
export async function auth<R extends { data: unknown; error: { message: string; code?: string; name?: string; status?: number } | null }>(work: PromiseLike<R>): Promise<R['data']> {
  const { data, error } = await work
  if (error) throw problem(error)
  return data
}

/** Today's book for whoever is signed in, or null if they aren't in a company. Opens the day first if nobody has yet. */
export async function getBook(): Promise<Book | null> {
  const book = await call<Book | null>('get_book')
  if (!book || book.day >= book.today) return book
  await server('open-day')
  return call<Book | null>('get_book')
}
