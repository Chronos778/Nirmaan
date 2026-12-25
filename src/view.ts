/** Which layout to open: the phone app, or the wide one that puts every site side by side. */
export type View = 'office' | 'phone'
const KEY = 'nirmaan-view'
/** Narrower than this, the wide layout is too tight to use. */
export const WIDE = 1024

/** The address wins, then what this person last chose on this device, then the size of the screen. */
export function pickView(hash: string, chosen: string | null, width: number): View {
  if (hash === '#office') return 'office'
  if (chosen === 'office' || chosen === 'phone') return chosen
  return width >= WIDE ? 'office' : 'phone'
}

const saved = () => { try { return localStorage.getItem(KEY) } catch { return null } }
export const currentView = () => pickView(location.hash, saved(), window.innerWidth)

export function chooseView(view: View) {
  try { localStorage.setItem(KEY, view) } catch { /* private window: the address still carries it */ }
  history.replaceState(null, '', location.pathname + location.search + (view === 'office' ? '#office' : ''))
  location.reload()
}
