import { Contacts } from '../pages/Contacts'
import { useState } from 'react'
import { LANG_SHORT, setLang, useLang, useT, type Lang } from '../services/i18n'
import { Calendar } from '../pages/Calendar'
import { Home } from './Home'
import { Money } from '../pages/Money'
import { initials, News, TABS, type Tab } from './Phone'
import { AppProvider, Drawer, Offline, useApp, useSites } from './shared'
import { AskButton } from '../components/AskButton'
import { SheetBody } from './sheets'
import { Sites } from '../pages/Sites'
import { Stock } from '../pages/Stock'
import { Workers, type WorkerFilter } from '../pages/Workers'
import { time, todayShort } from '../services/words'
import '../styles/office.css'
import '../styles/overview.css'

/** The wide view for the office. Same records and same sheets as the phone. */
export const App = () => <AppProvider><Office /></AppProvider>

function Office() {
  const [page, setPageOnly] = useState<Tab>('Today')
  const [filter, setFilter] = useState<WorkerFilter>(null)
  const setPage = (p: Tab, f: WorkerFilter = null) => { setFilter(f); setPageOnly(p); window.scrollTo(0, 0) }
  const { sheet, open, role, company, me, now, live } = useApp()
  const sites = useSites()
  const t = useT()
  const lang = useLang()
  const isSup = role === 'supervisor'
  const navTabs = [...(isSup ? TABS.filter((tb) => tb !== 'Money') : TABS), 'Calendar' as const, 'Contacts' as const]
  const activePage = isSup && page === 'Money' ? 'Today' : page
  return (
    <div className={`office on-${activePage.toLowerCase()}`}>
      <header className="top">
        <span className="brand"><img src="/icon.svg" alt="" width="34" height="34" />Nirmaan</span>
        <nav aria-label="Main">
          {navTabs.map((p) => <button key={p} aria-current={p === activePage ? 'page' : undefined} onClick={() => setPage(p)}>{t(p)}</button>)}
        </nav>
        <span className="when"><b>{role === 'supervisor' ? sites.map((s) => s.name).join(', ') : company.name}</b><i className={`syncdot ${live ? 'on' : 'off'}`} aria-hidden="true" /> {live ? '' : `${t('Offline')} · `}{todayShort()}, {time(now)}</span>
        <div className="langmini" role="group" aria-label={t('Language')}>
          {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_SHORT[l]}</button>
          ))}
        </div>
        <button className="btn small change" onClick={() => open({ kind: 'report' })}>{t('ReportChange')}</button>
        <button className="mebtn" aria-label={`Your account, ${me.name}`} onClick={() => open({ kind: 'account' })}>{initials(me.name)}</button>
      </header>
      <Offline />
      {activePage === 'Today' ? <Home showWorkers={(f) => setPage('Workers', f)} showCalendar={() => setPage('Calendar')} showMoney={() => setPage('Money')} /> : (
        <main className={`page p-${activePage.toLowerCase()}`}>
          <h1>{t(activePage)}</h1>
          {activePage === 'Calendar' && <Calendar />}
          {activePage === 'Workers' && <Workers start={filter} />}
          {activePage === 'Sites' && <Sites />}
          {activePage === 'Stock' && <Stock />}
          {activePage === 'Money' && !isSup && <Money />}
          {activePage === 'Contacts' && <Contacts />}
        </main>
      )}
      {activePage !== 'Today' && <News />}
      <AskButton />
      {sheet && <Drawer><SheetBody sheet={sheet} /></Drawer>}
    </div>
  )
}
