import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { SITES, TRADES, TRADE_NAME, type Item, type PlaceId, type SiteId, type Trade } from './data'
import { Hat } from './Hat'
import { Icon } from './Icon'
import type { Trip } from './LineMap'
import * as ops from './ops'
import { setState, useOps } from './store'

export type Sheet =
  | { kind: 'place'; place: PlaceId }
  | { kind: 'person'; id: number }
  | { kind: 'attendance'; site: SiteId }
  | { kind: 'stock'; site: SiteId; item: Item }
  | { kind: 'progress'; site: SiteId }
  | { kind: 'expense'; site?: SiteId }
  | { kind: 'need'; site?: SiteId }
  | { kind: 'late' }
  | { kind: 'payment'; id?: string }
  | { kind: 'hire' }
  | { kind: 'who' }
  | { kind: 'report' }
  | { kind: 'cash' }
  | { kind: 'todo' }
  | { kind: 'photos'; of: { site: SiteId } | { worker: number } }
  | { kind: 'date'; date?: string }

interface AppValue {
  state: ops.State
  act: (next: ops.State) => void
  undo: () => void
  clear: () => void
  trip: Trip | null
  fresh: boolean
  sheet: Sheet | null
  /** Open a sheet. Sheets stack, so Back returns to the one before. */
  open: (s: Sheet) => void
  back: (() => void) | null
  close: () => void
}
const Ctx = createContext<AppValue>(null!)
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }: { children: ReactNode }) {
  const state = useOps()
  const [stack, setStack] = useState<Sheet[]>([])
  const [trip, setTrip] = useState<Trip | null>(null)
  const [fresh, setFresh] = useState(false)

  useEffect(() => {
    if (!fresh) return
    const t = setTimeout(() => setFresh(false), 9000)
    return () => clearTimeout(t)
  }, [fresh, state])

  const value: AppValue = {
    state, trip, fresh, sheet: stack.at(-1) ?? null,
    act: (next) => {
      const hats = next.at(-1)!.moves.map(({ from, to, as }) => ({ from, to, as }))
      setState(next); setStack([]); setFresh(true)
      setTrip(hats.length ? { id: Date.now(), hats } : null)
    },
    undo: () => { setState(state.slice(0, -1)); setTrip(null); setFresh(false) },
    clear: () => { setState([]); setTrip(null); setFresh(false); setStack([]) },
    open: (s) => setStack([...stack, s]),
    back: stack.length > 1 ? () => setStack(stack.slice(0, -1)) : null,
    close: () => setStack([]),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** 9:41, without am or pm, for tight spots. */
export const hour = (min: number) => ops.clock(min).split(' ')[0]

/** Bottom sheet on a phone, side panel in the office. The browser's dialog handles focus and Escape. */
export function Drawer({ children }: { children: ReactNode }) {
  const { sheet, back, close } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  // Start on the sheet itself, so no button lights up before anyone touches it.
  useEffect(() => { ref.current!.showModal(); ref.current!.querySelector<HTMLElement>('.inside')!.focus() }, [])
  useEffect(() => { ref.current!.scrollTop = 0 }, [sheet])
  return (
    <dialog ref={ref} className="sheet" onClose={close} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="inside" tabIndex={-1}>
        <div className="grip">
          {back ? <button className="round" onClick={back} aria-label="Back"><Icon name="back" /></button> : <span />}
          <button className="round shut" onClick={close} aria-label="Close"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

/** A station name board, the one mark for a place. */
export function Plate({ site }: { site: PlaceId }) {
  if (site === 'camp') return <span className="plate camp">Labour camp</span>
  const s = ops.site(site)
  return <span className="plate"><span lang="mr">{s.marathi}</span>{s.name}</span>
}

export function SitePick({ value, set, sites = SITES.map((s) => s.id) }: { value?: SiteId; set: (s: SiteId) => void; sites?: SiteId[] }) {
  return (
    <fieldset className="pick sites"><legend>Site</legend>
      {sites.map((s) => <button key={s} type="button" aria-pressed={s === value} onClick={() => set(s)}>{ops.site(s).name}</button>)}
    </fieldset>
  )
}
export function TradePick({ value, set }: { value?: Trade; set: (t: Trade) => void }) {
  return (
    <fieldset className="pick trades"><legend>Trade</legend>
      {TRADES.map((t) => (
        <button key={t} type="button" aria-pressed={t === value} onClick={() => set(t)}><Hat trade={t} />{cap(TRADE_NAME[t][0])}</button>
      ))}
    </fieldset>
  )
}
export function Pick<T extends string>({ label, value, set, options }: { label: string; value?: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <fieldset className="pick"><legend>{label}</legend>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => set(v)}>{text}</button>)}
    </fieldset>
  )
}
export function Stepper({ label, value, set, min, max, step = 1, unit = '' }: { label: string; value: number; set: (n: number) => void; min: number; max: number; step?: number; unit?: string }) {
  const to = (n: number) => set(Math.min(max, Math.max(min, n)))
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" onClick={() => to(value - step)} disabled={value <= min} aria-label="Less">−</button>
      <output>{value.toLocaleString('en-IN')}{unit}</output>
      <button type="button" onClick={() => to(value + step)} disabled={value >= max} aria-label="More">+</button>
    </div>
  )
}

/** What the change does to everything else, then the button that makes it. */
export function Confirm({ next, quiet, children }: { next: ops.State | null; quiet?: boolean; children: ReactNode }) {
  const { state, act } = useApp()
  const list = next ? ops.consequences(state, next) : []
  return (
    <div className="confirm">
      {next && !quiet && (
        <div aria-live="polite">
          <h3>What this changes</h3>
          {list.length ? <ul>{list.map((c) => <li key={c.text} className={c.bad ? 'worse' : 'fine'}>{c.text}</li>)}</ul> : <p>Nothing else is affected.</p>}
        </div>
      )}
      <button className="btn go" disabled={!next} onClick={() => next && act(next)}>{children}</button>
    </div>
  )
}
