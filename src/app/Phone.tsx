import { useState } from 'react'
import { Calendar } from '../pages/Calendar'
import { useT } from '../services/i18n'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { AppProvider, Drawer, Offline, useApp, useSites } from './shared'
import { AskButton } from '../components/AskButton'
import { SheetBody } from './sheets'
import { Today } from '../pages/Today'
import { Workers, type WorkerFilter } from '../pages/Workers'
import { Sites } from '../pages/Sites'
import { Stock } from '../pages/Stock'
import { Money } from '../pages/Money'
import { say, todayShort } from '../services/words'
import '../styles/phone.css'
import '../styles/phone-views.css'

export const TABS = ['Today', 'Workers', 'Sites', 'Stock', 'Money'] as const
/** The calendar is a full page opened from Home, not a sixth tab. */
export type Tab = (typeof TABS)[number] | 'Calendar' | 'Contacts'

export const Phone = () => <AppProvider><Shell /></AppProvider>

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0].toUpperCase()).join('')

function Shell() {
  const [tab, setTab] = useState<Tab>('Today')
  const [filter, setFilter] = useState<WorkerFilter>(null)
  const { sheet, state, open, role, me, live } = useApp()
  const sites = useSites()
  const t = useT()
  const isSup = role === 'supervisor'
  const tabs = isSup ? TABS.filter((tb) => tb !== 'Money') : TABS
  const activeTab = isSup && tab === 'Money' ? 'Today' : tab
  const low = sites.some((s) => ops.siteDecisions(state, s.id).some((d) => d.kind === 'stock'))
  const { lowest } = ops.cashbook(state)
  const cash = ops.cashToday(state)
  const go = (nextTab: Tab, f: WorkerFilter = null) => { setFilter(f); setTab(nextTab) }
  return (
    <div className="phone">
      <header className="ptop">
        {activeTab === 'Today' ? <><img className="logo" src="/icon.svg" alt="" width="42" height="42" /><h1 className="pbrand">Nirmaan</h1></> : activeTab === 'Calendar' ? <><button className="round backhome" aria-label="Back to Today" onClick={() => go('Today')}><Icon name="back" /></button><h1>{t(activeTab)}</h1></> : <h1>{t(activeTab)}</h1>}
        {isSup ? <span className="rolepill">{sites.length === 1 ? sites[0].name : `${sites.length} ${say('sites', 'साईट', 'साइट')}`}</span> : activeTab === 'Money' ? <button className="onsea" onClick={() => open({ kind: 'expense' })}><Icon name="plus" />{t('Expense')}</button> : <button className={`wallet ${lowest.balance < 0 ? 'bad' : ''}`} aria-label={`Cash left after today, ${ops.rupees(cash)}`} onClick={() => open({ kind: 'cash' })}><Icon name="rupee" />{ops.rupees(cash).replace('₹', '')}</button>}
        <button className="mebtn" aria-label={`Your account, ${me.name}`} onClick={() => open({ kind: 'account' })}>{initials(me.name)}</button>
        <small className="submeta"><i className={`syncdot ${live ? 'on' : 'off'}`} aria-hidden="true" />{todayShort()}{live ? '' : ` · ${t('Offline')}`}</small>
      </header>
      <Offline />
      {activeTab === 'Today' && <Today showWorkers={(f) => go('Workers', f)} showCalendar={() => go('Calendar')} />}
      {activeTab === 'Calendar' && <main className="page"><Calendar /></main>}
      {activeTab === 'Workers' && <main className="page"><Workers start={filter} /></main>}
      {activeTab === 'Sites' && <main className="page"><Sites /></main>}
      {activeTab === 'Stock' && <main className="page"><Stock /></main>}
      {activeTab === 'Money' && !isSup && <main className="page"><Money /></main>}
      <News />
      <AskButton />
      <nav className="tabs" aria-label="Main" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((tb) => (
          <button key={tb} aria-current={tb === activeTab || (tb === 'Today' && activeTab === 'Calendar') ? 'page' : undefined} onClick={() => go(tb)}>
            <span><TabIcon tab={tb} />{((tb === 'Stock' && low) || (tb === 'Money' && lowest.balance < 0)) && <i className="dot" aria-label="needs attention" />}</span>{t(tb)}
          </button>
        ))}
      </nav>
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}

/** The change just made, with Undo if it was made here. */
export function News() {
  const { news, mine, undo, money, live } = useApp()
  const t = useT()
  if (!news) return null
  const cost = ops.actionCost(news)
  return (
    <div className="toast" role="status">
      <span><strong>{news.label}</strong>{news.lost ?? (!mine ? `From ${news.by}` : cost && money ? `${ops.rupees(cost)} added to costs` : live ? 'Every screen is updated' : "Will be sent when you're back online")}</span>
      {mine && <button onClick={() => undo(news.id)}>{t('Undo')}</button>}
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
