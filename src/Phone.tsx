import { useState } from 'react'
import { Calendar } from './Calendar'
import { NOW } from './data'
import { Icon } from './Icon'
import * as ops from './ops'
import { AppProvider, Drawer, Offline, useApp } from './shared'
import { SheetBody } from './sheets'
import { Today } from './Today'
import { Workers, type WorkerFilter } from './Workers'
import { Sites } from './Sites'
import { Stock } from './Stock'
import { Money } from './Money'
import './phone.css'

export const TABS = ['Today', 'Workers', 'Sites', 'Stock', 'Money'] as const
/** The calendar is a full page opened from Home, not a sixth tab. */
export type Tab = (typeof TABS)[number] | 'Calendar'

export const Phone = () => <AppProvider><Shell /></AppProvider>

function Shell() {
  const [tab, setTab] = useState<Tab>('Today')
  const [filter, setFilter] = useState<WorkerFilter>(null)
  const { sheet, state, open } = useApp()
  const low = ops.siteDecisions(state).some((d) => d.kind === 'stock')
  const { lowest } = ops.cashbook(state)
  const cash = ops.cashToday(state)
  const go = (t: Tab, f: WorkerFilter = null) => { setFilter(f); setTab(t) }
  return (
    <div className="phone">
      <header className="ptop">
        {tab === 'Today' ? <><img className="logo" src="/icon.svg" alt="" width="42" height="42" /><span className="pbrand">NirmaanOps</span></> : tab === 'Calendar' ? <><button className="round backhome" aria-label="Back to Today" onClick={() => go('Today')}><Icon name="back" /></button><h1>{tab}</h1></> : <h1>{tab}</h1>}
        {tab === 'Money' ? <button className="onsea" onClick={() => open({ kind: 'expense' })}><Icon name="plus" />Expense</button> : <button className={`wallet ${lowest.balance < 0 ? 'bad' : ''}`} aria-label={`Cash after today's wages, ${ops.rupees(cash)}`} onClick={() => open({ kind: 'cash' })}><Icon name="rupee" />{ops.rupees(cash).replace('₹', '')}</button>}
        <small>Sat 26 Dec, {ops.clock(NOW)}</small>
      </header>
      <Offline />
      {tab === 'Today' && <Today showWorkers={(f) => go('Workers', f)} showCalendar={() => go('Calendar')} />}
      {tab === 'Calendar' && <main className="page"><Calendar /></main>}
      {tab === 'Workers' && <main className="page"><Workers start={filter} /></main>}
      {tab === 'Sites' && <main className="page"><Sites /></main>}
      {tab === 'Stock' && <main className="page"><Stock /></main>}
      {tab === 'Money' && <main className="page"><Money /></main>}
      <News />
      <nav className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab || (t === 'Today' && tab === 'Calendar') ? 'page' : undefined} onClick={() => go(t)}>
            <span><TabIcon tab={t} />{((t === 'Stock' && low) || (t === 'Money' && lowest.balance < 0)) && <i className="dot" aria-label="needs attention" />}</span>{t}
          </button>
        ))}
      </nav>
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}

/** The change just made, with Undo if it was made here. */
export function News() {
  const { news, mine, undo } = useApp()
  if (!news) return null
  const cost = ops.actionCost(news)
  return (
    <div className="toast" role="status">
      <span><strong>{news.label}</strong>{news.lost ?? (!mine ? `From ${news.by}` : cost ? `${ops.rupees(cost)} added to costs` : 'Every screen is updated')}</span>
      {mine && <button onClick={() => undo(news.id)}>Undo</button>}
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
