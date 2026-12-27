import { createContext, useContext, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { TRADES, TRADE_NAME, type Item, type PlaceId, type SiteId, type Trade, type Site } from '../domain/data'
import { Hat } from '../components/Hat'
import { useT } from '../services/i18n'
import { Icon } from '../components/Icon'
import type { Trip } from '../maps/LineMap'
import * as ops from '../domain/ops'
import type { Heard } from '../voice/heard'
import { say } from '../services/words'
import { clear, commit, gotRefused, remove, useShared, type Shared } from '../services/store'

export type Sheet =
  | { kind: 'place'; place: PlaceId }
  | { kind: 'person'; id: number }
  | { kind: 'attendance'; site: SiteId; heard?: Heard }
  | { kind: 'stock'; site: SiteId; item: Item }
  | { kind: 'progress'; site: SiteId }
  | { kind: 'expense'; site?: SiteId }
  | { kind: 'need'; site?: SiteId }
  | { kind: 'late' }
  | { kind: 'payment'; id?: string }
  | { kind: 'bill' }
  | { kind: 'buy'; site?: SiteId; item?: Item }
  | { kind: 'stop'; site?: SiteId }
  | { kind: 'start'; name?: string; draft?: { name?: string; kind?: Site['kind']; budget?: number; finish?: string } }
  | { kind: 'assistant' }
  | { kind: 'spot'; site: SiteId }
  | { kind: 'hire'; site?: SiteId; trade?: Trade }
  | { kind: 'import' }
  | { kind: 'register' }
  | { kind: 'who' }
  | { kind: 'report' }
  | { kind: 'cash' }
  | { kind: 'todo' }
  | { kind: 'photos'; of: { site: SiteId } | { worker: number } }
  | { kind: 'date'; date?: string }
  | { kind: 'work'; site: SiteId }
  | { kind: 'bank' }
  | { kind: 'rates' }
  | { kind: 'team' }
  | { kind: 'editsite'; site: SiteId }
  | { kind: 'editworker'; worker: number }
  | { kind: 'contacts'; tab?: 'workers' | 'supplier' | 'trade' }
  | { kind: 'contact'; id?: string; as: 'supplier' | 'trade'; item?: Item }
  | { kind: 'material'; id?: string }
  | { kind: 'account' }
  | { kind: 'data' }
  | { kind: 'summary' }
  | { kind: 'whatsapp' }
  | { kind: 'calls' }
  | { kind: 'preview'; title: string; next: ops.State; cta: string }

interface AppValue extends Shared {
  act: (next: ops.State, stay?: boolean) => void
  /** Takes back one change, whoever made it. */
  undo: (id: string) => void
  /** Takes back every change, for everyone. */
  clear: () => void
  trip: Trip | null
  sheet: Sheet | null
  /** Open a sheet. Sheets stack, so Back returns to the one before. */
  open: (s: Sheet) => void
  back: (() => void) | null
  close: () => void
}
const Ctx = createContext<AppValue>(null!)
export const useApp = () => useContext(Ctx)

export function AppProvider({ children }: { children: ReactNode }) {
  const shared = useShared()
  const [stack, setStack] = useState<Sheet[]>([])
  const { news } = shared

  const value: AppValue = {
    ...shared, sheet: stack.at(-1) ?? null,
    trip: news?.moves.length ? { id: news.id, hats: news.moves } : null,
    act: (next, stay) => { commit(next.at(-1)!); if (!stay) setStack([]) },
    undo: (id) => remove([id]),
    clear: () => { clear(); setStack([]) },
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
  const { state } = useApp()
  if (site === 'camp') return <span className="plate camp">Labour camp</span>
  const s = ops.site(state, site)
  return <span className="plate">{s.marathi && <span lang="mr">{s.marathi}</span>}{s.name}</span>
}

export function SitePick({ value, set, sites }: { value?: SiteId; set: (s: SiteId) => void; sites?: SiteId[] }) {
  const { state, role, me } = useApp()
  const all = sites ?? ops.sites(state).map((s) => s.id)
  // A supervisor records things only for the sites they look after.
  const shown = role === 'supervisor' ? all.filter((s) => me.sites.includes(s)) : all
  return (
    <fieldset className="pick sites"><legend>Site</legend>
      {shown.map((s) => <button key={s} type="button" aria-pressed={s === value} onClick={() => set(s)}>{ops.site(state, s).name}</button>)}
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
/** `show` replaces the number, such as with the day it stands for. */
export function Stepper({ label, value, set, min, max, step = 1, unit = '', show }: { label: string; value: number; set: (n: number) => void; min: number; max: number; step?: number; unit?: string; show?: string }) {
  const to = (n: number) => set(Math.min(max, Math.max(min, n)))
  // Holding a button keeps counting, faster the longer it is held. A tap is one step, and a swipe that scrolls is none.
  const timer = useRef(0), repeated = useRef(false)
  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])
  const hold = (by: number) => ({
    onPointerDown: (e: PointerEvent) => {
      if (e.button) return
      stop(); repeated.current = false
      let now = value, wait = 160
      const tick = () => {
        const next = Math.min(max, Math.max(min, now + by))
        if (next === now) return
        now = next; repeated.current = true; set(now)
        wait = Math.max(35, wait * 0.85)
        timer.current = window.setTimeout(tick, wait)
      }
      timer.current = window.setTimeout(tick, 400)
    },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onBlur: stop,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    // The click that ends a hold has already been counted.
    onClick: () => { if (repeated.current) repeated.current = false; else to(value + by) },
  })
  return (
    <div className="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button type="button" {...hold(-step)} disabled={value <= min} aria-label="Less">−</button>
      <output>{show ?? <>{value.toLocaleString('en-IN')}{unit}</>}</output>
      <button type="button" {...hold(step)} disabled={value >= max} aria-label="More">+</button>
    </div>
  )
}

/** Says so when this screen may be behind the others. */
export function Offline() {
  const { live, waiting, refused } = useApp()
  if (refused.length) {
    return (
      <div className="offline refused" role="alert">
        <p><b>{refused.length === 1 ? "A change wasn't saved." : `${refused.length} changes weren't saved.`}</b> {refused.slice(0, 3).map((r) => `${r.label}: ${r.why[0].toLowerCase()}${r.why.slice(1)}.`).join(' ')}</p>
        <button className="textbtn" onClick={gotRefused}>OK</button>
      </div>
    )
  }
  if (live) return null
  return <p className="offline" role="status"><b>No connection.</b> {waiting ? `${waiting} ${waiting === 1 ? 'change' : 'changes'} will be sent when it's back.` : 'Others may have changed things since.'}</p>
}

/** What the change does to everything else, then the button that makes it. */
export function Confirm({ next, quiet, then, children }: { next: ops.State | null; quiet?: boolean; then?: () => void; children: ReactNode }) {
  const { state, act, money } = useApp()
  const t = useT()
  const list = next ? ops.consequences(state, next, money) : []
  return (
    <div className="confirm">
      {next && !quiet && (
        <div aria-live="polite">
          <h3>{t('WhatThisChanges')}</h3>
          {list.length ? <ul>{list.map((c) => <li key={c.text} className={c.bad ? 'worse' : 'fine'}><span>{c.text}{c.why && <small className="why">{c.why}</small>}</span></li>)}</ul> : <p>Nothing else is affected.</p>}
        </div>
      )}
      <button className="btn go" disabled={!next} onClick={() => { if (!next) return; act(next, !!then); then?.() }}>{children}</button>
    </div>
  )
}

/** How much is built against how much of the budget is spent. Red when spending is well ahead. */
/** A little spending against a big budget rounds to nothing, which would read as not recorded. */
export const pctSpent = (pct: number, amount: number) => (!pct && amount > 0 ? '<1%' : `${pct}%`)
export const Bars = ({ done, spent, amount = 0 }: { done: number; spent: number; amount?: number }) => {
  const { money } = useApp()
  return <>
    <span className="built"><span>{say('Built', 'काम', 'काम')}</span><i><u style={{ width: `${Math.min(100, done)}%` }} /></i><b>{done}%</b></span>
    {money && <span className={`built spent ${spent - done > 5 ? 'too' : ''}`}><span>{say('Spent', 'खर्च', 'खर्च')}</span><i><u style={{ width: `${Math.min(100, spent)}%` }} /></i><b>{pctSpent(spent, amount)}</b></span>}
    {money && amount > 0 && <span className="spentsum">{ops.rupees(amount)} {say('spent so far', 'आतापर्यंत खर्च', 'अब तक खर्च')}</span>}
  </>
}
/** The sites someone works with: all of them for the office, their own for a supervisor. */
export function useSites() {
  const { state, role, me } = useApp()
  return ops.sites(state).filter((s) => role !== 'supervisor' || me.sites.includes(s.id))
}
