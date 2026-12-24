import { useSyncExternalStore } from 'react'
import type { State } from './ops'

// Today's changes, kept in this browser. Every open tab shows the same list.
// A shared server would replace only this file.
const KEY = 'nirmaanops-changes-2026-12-26'
const listeners = new Set<() => void>()

function read(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch { return [] }
}
let state = read()
const tell = () => listeners.forEach((l) => l())
window.addEventListener('storage', (e) => { if (e.key === KEY) { state = read(); tell() } })

export function setState(next: State) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private window: keep going in memory */ }
  tell()
}
export const useOps = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => state)
