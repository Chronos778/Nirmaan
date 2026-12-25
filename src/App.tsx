import { useState } from 'react'
import { DATE, NOW } from './data'
import { clock } from './ops'
import * as ops from './ops'
import { LANG_SHORT, setLang, useLang, useT, type Lang } from './i18n'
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
        {role !== 'owner' && <button className="rolechip" onClick={() => open({ kind: 'report' })}>{role === 'supervisor' ? `${t('Supervisor')}: ${ops.site(state, roleSite)?.name ?? ''}` : t('Manager')}</button>}
        <span className="when"><i className={`syncdot ${live === false ? 'off' : live ? 'on' : ''}`} aria-hidden="true" />{live === false ? `${t('Offline')} · ` : `${t('Live')} · `}{DATE}, {clock(NOW)}</span>
        <div className="langmini" role="group" aria-label={t('Language')}>
          {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_SHORT[l]}</button>
          ))}
        </div>
        <button className="btn small change" onClick={() => open({ kind: 'report' })}>{t('ReportChange')}</button>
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
