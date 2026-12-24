import { useState } from 'react'
import { DATE, NOW } from './data'
import { clock } from './ops'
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
  const { sheet, open } = useApp()
  return (
    <div className={`office on-${page.toLowerCase()}`}>
      <header className="top">
        <span className="brand"><img src="/icon.svg" alt="" width="34" height="34" />NirmaanOps</span>
        <nav aria-label="Main">
          {[...TABS, 'Calendar' as const].map((p) => <button key={p} aria-current={p === page ? 'page' : undefined} onClick={() => setPage(p)}>{p}</button>)}
        </nav>
        <span className="when">{DATE}, {clock(NOW)}</span>
        <button className="btn small change" onClick={() => open({ kind: 'report' })}>Report a change</button>
      </header>
      <Offline />
      {page === 'Today' ? <Home /> : (
        <main className={`page p-${page.toLowerCase()}`}>
          <h1>{page}</h1>
          {page === 'Calendar' && <Calendar />}
          {page === 'Workers' && <Workers />}
          {page === 'Sites' && <Sites />}
          {page === 'Stock' && <Stock />}
          {page === 'Money' && <Money />}
        </main>
      )}
      {page !== 'Today' && <News />}
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}
