import { useState } from 'react'
import { NOW } from './data'
import { Icon } from './Icon'
import * as ops from './ops'
import { AppProvider, Drawer, useApp } from './shared'
import { SheetBody } from './sheets'
import { Today } from './Today'
import { Workers, type WorkerFilter } from './Workers'
import { Sites } from './Sites'
import { Stock } from './Stock'
import { Money } from './Money'
import './phone.css'

export const TABS = ['Today', 'Workers', 'Sites', 'Stock', 'Money'] as const
export type Tab = (typeof TABS)[number]

export const Phone = () => <AppProvider><Shell /></AppProvider>

function Shell() {
  const [tab, setTab] = useState<Tab>('Today')
  const [filter, setFilter] = useState<WorkerFilter>(null)
  const { sheet, state, open } = useApp()
  const low = ops.siteDecisions(state).some((d) => d.kind === 'stock')
  const { rows, lowest } = ops.cashbook(state)
  const cash = rows.filter((r) => r.inDays === 0).at(-1)!.balance
  const go = (t: Tab, f: WorkerFilter = null) => { setFilter(f); setTab(t) }
  return (
    <div className="phone">
      <header className="ptop">
        {tab === 'Today' ? <span className="pbrand">NirmaanOps</span> : <h1>{tab}</h1>}
        <button className={`wallet ${lowest.balance < 0 ? 'bad' : ''}`} aria-label={`Cash after today's wages, ${ops.rupees(cash)}`} onClick={() => open({ kind: 'cash' })}><Icon name="rupee" />{ops.rupees(cash).slice(1)}</button>
        <small>Sat 26 Dec, {ops.clock(NOW)}</small>
      </header>
      {tab === 'Today' && <Today showWorkers={(f) => go('Workers', f)} />}
      {tab === 'Workers' && <main className="page"><Workers start={filter} /></main>}
      {tab === 'Sites' && <main className="page"><Sites /></main>}
      {tab === 'Stock' && <main className="page"><Stock /></main>}
      {tab === 'Money' && <main className="page"><Money /></main>}
      <News />
      <nav className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => go(t)}>
            <span><TabIcon tab={t} />{((t === 'Stock' && low) || (t === 'Money' && lowest.balance < 0)) && <i className="dot" aria-label="needs attention" />}</span>{t}
          </button>
        ))}
      </nav>
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}

/** The change just made, with Undo. */
export function News() {
  const { state, fresh, undo } = useApp()
  const last = state.at(-1)
  if (!last || !fresh) return null
  const cost = ops.actionCost(last)
  return (
    <div className="toast" role="status">
      <span><strong>{last.label}</strong>{cost ? `${ops.rupees(cost)} added to costs` : 'Every screen is updated'}</span>
      <button onClick={undo}>Undo</button>
    </div>
  )
}

export function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg viewBox="0 0 28 24" aria-hidden="true">
      {tab === 'Today' && <path d="M4 11.500 14 3l10 8.500M7 9.500V21h14V9.500M11.500 21v-6.500h5V21" />}
      {tab === 'Workers' && <path d="M5 17C5 9 9 4.500 14 4.500S23 9 23 17M2 18.500h24M11.500 17V4.500h5V17" />}
      {tab === 'Sites' && <path d="M3 22h22M6 22V9h9v13M15 22V3h7v19M9 13h3M9 17h3M18 7h1M18 11h1M18 15h1" />}
      {tab === 'Stock' && <path d="M6 4h16l-1.500 4L22 21H6L7.500 8ZM7.500 8h13" />}
      {tab === 'Money' && <path d="M8 4h12M8 9h12M8 4h4.500a5 5 0 0 1 0 10H8l8.500 7.500" />}
    </svg>
  )
}
