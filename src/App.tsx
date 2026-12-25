import { useState } from 'react'
import { dateShort } from './data'
import { clock } from './ops'
import { LANG_SHORT, setLang, useLang, useT, type Lang } from './i18n'
import { Calendar } from './Calendar'
import { Home } from './Home'
import { Money } from './Money'
import { initials, News, TABS, type Tab } from './Phone'
import { AppProvider, Drawer, Offline, useApp, useSites } from './shared'
import { SheetBody } from './sheets'
import { Sites } from './Sites'
import { Stock } from './Stock'
import { Workers } from './Workers'
import './office.css'

/** The wide view for the office. Same records and same sheets as the phone. */
export const App = () => <AppProvider><Office /></AppProvider>

function Office() {
  const [page, setPage] = useState<Tab>('Today')
  const { sheet, open, role, company, me, now, live } = useApp()
  const sites = useSites()
  const t = useT()
  const lang = useLang()
  const isSup = role === 'supervisor'
  const navTabs = [...(isSup ? TABS.filter((tb) => tb !== 'Money') : TABS), 'Calendar' as const]
  const activePage = isSup && page === 'Money' ? 'Today' : page
  return (
    <div className={`office on-${activePage.toLowerCase()}`}>
      <header className="top">
        <span className="brand"><img src="/icon.svg" alt="" width="34" height="34" />Nirmaan</span>
        <nav aria-label="Main">
          {navTabs.map((p) => <button key={p} aria-current={p === activePage ? 'page' : undefined} onClick={() => setPage(p)}>{t(p)}</button>)}
        </nav>
        <span className="when"><b>{role === 'supervisor' ? sites.map((s) => s.name).join(', ') : company.name}</b><i className={`syncdot ${live ? 'on' : 'off'}`} aria-hidden="true" /> {live ? '' : `${t('Offline')} · `}{dateShort()}, {clock(now)}</span>
        <div className="langmini" role="group" aria-label={t('Language')}>
          {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_SHORT[l]}</button>
          ))}
        </div>
        <button className="btn small change" onClick={() => open({ kind: 'report' })}>{t('ReportChange')}</button>
        <button className="mebtn" aria-label={`Your account, ${me.name}`} onClick={() => open({ kind: 'account' })}>{initials(me.name)}</button>
      </header>
      <Offline />
      {activePage === 'Today' ? <Home /> : (
        <main className={`page p-${activePage.toLowerCase()}`}>
          <h1>{t(activePage)}</h1>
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
