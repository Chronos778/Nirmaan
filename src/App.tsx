import { useState } from 'react'
import { DATE, NOW } from './data'
import { clock } from './ops'
import * as ops from './ops'
import { Calendar } from './Calendar'
import { Home } from './Home'
import { Money } from './Money'
import { News, TABS, type Tab } from './Phone'
import { AppProvider, Drawer, Offline, useApp } from './shared'
import { SheetBody } from './sheets'
import { Sites } from './Sites'
import { Stock } from './Stock'
import { Workers } from './Workers'
import './office.css'

/** The wide view for the office. Same records and same sheets as the phone. */
export const App = () => <AppProvider><Office /></AppProvider>

function Office() {
  const [page, setPage] = useState<Tab>('Today')
  const { sheet, open, role, roleSite, state, live } = useApp()
  const isSup = role === 'supervisor'
  const navTabs = [...(isSup ? TABS.filter((t) => t !== 'Money') : TABS), 'Calendar' as const]
  const activePage = isSup && page === 'Money' ? 'Today' : page
  return (
    <div className={`office on-${activePage.toLowerCase()}`}>
      <header className="top">
        <span className="brand"><img src="/icon.svg" alt="" width="34" height="34" />Nirmaan</span>
        <nav aria-label="Main">
          {navTabs.map((p) => <button key={p} aria-current={p === activePage ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
        </nav>
        {role !== 'owner' && <button className="rolechip" onClick={() => open({ kind: 'report' })}>{role === 'supervisor' ? `Supervisor: ${ops.site(state, roleSite)?.name ?? ''}` : 'Manager'}</button>}
        <span className="when"><i className={`syncdot ${live === false ? 'off' : live ? 'on' : ''}`} aria-hidden="true" />{live === false ? 'Offline · ' : 'Live · '}{DATE}, {clock(NOW)}</span>
        <button className="btn small change" onClick={() => open({ kind: 'report' })}>Report a change</button>
      </header>
      <Offline />
      {activePage === 'Today' ? <Home /> : (
        <main className={`page p-${activePage.toLowerCase()}`}>
          <h1>{activePage}</h1>
          {activePage === 'Calendar' && <Calendar />}
          {activePage === 'Workers' && <Workers />}
          {activePage === 'Sites' && <Sites />}
          {activePage === 'Stock' && <Stock />}
          {activePage === 'Money' && !isSup && <Money />}
        </main>
      )}
      {activePage !== 'Today' && <News />}
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}
