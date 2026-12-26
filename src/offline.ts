// What keeps the app useful without signal, tells people about news, and reports what broke.
import { call } from './cloud'
import type { Book } from './cloud'

const bookKey = (user: string) => `nirmaan-book-${user}`
/** The last records this person saw, so the app can open with no signal. */
export function keepBook(user: string, book: Book) {
  try { localStorage.setItem(bookKey(user), JSON.stringify(book)) } catch { /* full or private: it just won't open offline */ }
}
export function keptBook(user: string): Book | null {
  try { return JSON.parse(localStorage.getItem(bookKey(user)) ?? 'null') as Book | null } catch { return null }
}
/** Signing out takes the records off the phone. */
export function forgetBooks() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('nirmaan-book-')) localStorage.removeItem(k) } catch { /* private window */ }
}

export const canAlert = () => typeof Notification !== 'undefined'
export const alertsOn = () => canAlert() && Notification.permission === 'granted'
export const askAlerts = async () => canAlert() && (await Notification.requestPermission()) === 'granted'
/** Shown only while the app is open somewhere behind other things. */
export async function alertNews(title: string, body: string) {
  if (!alertsOn() || !document.hidden) return
  try {
    const sw = await navigator.serviceWorker?.getRegistration()
    if (sw) await sw.showNotification(title, { body, icon: '/icon-192.png', tag: title })
    else new Notification(title, { body, icon: '/icon-192.png' })
  } catch { /* the browser said no */ }
}

const told = new Set<string>()
export function report(what: unknown) {
  const text = (what instanceof Error ? `${what.message}\n${what.stack ?? ''}` : String(what)).slice(0, 500)
  if (told.has(text) || told.size >= 10) return
  told.add(text)
  void call('log_error', { p_message: text, p_place: location.pathname + location.hash.split('=')[0] }).catch(() => {})
}
