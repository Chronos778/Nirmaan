import { useState, type ReactNode } from 'react'
import { DATASET_NAME, ITEMS, ITEM_NAME, TRADES, TRADE_NAME, type SiteId, type Trade } from './data'
import { useT } from './i18n'
import { calendar } from './events'
import { comingSoon, eventSheet } from './Calendar'
import { dayName } from './dates'
import { CashArt, ClipboardArt, HookPortrait, ItemArt, PairPortrait, Portrait, TruckArt, WorkerArt } from './Art'
import { Icon, type IconName } from './Icon'
import * as ops from './ops'
import { Face, SitePicture } from './SitePhotos'
import { cap, useApp, type Sheet } from './shared'
import type { WorkerFilter } from './Workers'

interface Todo { key: string; tone: 'people' | 'stock' | 'roll' | 'cash' | 'site'; flag: string; big: string; text: string; sub: string; art: ReactNode; to: Sheet }

/** Everything waiting for a decision, most costly first. */
export function todoList(state: ops.State, onlySite?: SiteId): Todo[] {
  const raw = onlySite ? ops.siteDecisions(state, onlySite) : ops.decisions(state)
  const list: Todo[] = raw.map((d) => {
    if (d.kind === 'cash') return { key: 'cash', tone: 'cash', flag: d.day, big: ops.rupees(d.short), text: 'Cash short', sub: 'Bills due first', art: <CashArt />, to: { kind: 'cash' } }
    const s = ops.site(state, d.site)
    if (d.kind === 'gap') return { key: d.site + d.trade, tone: 'people', flag: s.name, big: `${d.short} short`, text: cap(TRADE_NAME[d.trade][d.short === 1 ? 0 : 1]), sub: s.today, art: <WorkerArt trade={d.trade} />, to: { kind: 'place', place: d.site } }
    return { key: d.site + d.item, tone: 'stock', flag: s.name, big: d.item === 'blocks' ? d.short.toLocaleString('en-IN') : ops.qty(d.short, d.item), text: `${ITEM_NAME[d.item]} short`, sub: `Truck ${cap(ops.stockAt(state, d.site, d.item)!.truck)}`, art: <ItemArt item={d.item} />, to: { kind: 'stock', site: d.site, item: d.item } }
  })
  const unsent: Todo[] = ops.sites(state).filter((s) => (!onlySite || s.id === onlySite) && !ops.hasReported(state, s.id)).map((s) => ({
    key: `${s.id}-roll`, tone: 'roll', flag: s.name, big: `${ops.everyone(state).filter((w) => ops.whereIs(state, w) === s.id).length} to mark`, text: 'Attendance', sub: 'Not sent yet', art: <ClipboardArt />, to: { kind: 'attendance', site: s.id },
  }))
  return [...list, ...unsent]
}

/** Good-to-know tiles that fill the grid when there are fewer than six problems. */
function calmList(state: ops.State, onlySite?: SiteId): Todo[] {
  const { lowest } = ops.cashbook(state)
  const slow = ops.sites(state).filter((s) => !onlySite || s.id === onlySite).map((s) => ({ s, p: ops.project(state, s.id) })).sort((a, b) => b.p.behind - a.p.behind)[0]
  const next = calendar(state).find((e) => e.kind === 'truck' && (!onlySite || e.site === onlySite))
  const loads = next ? calendar(state).filter((e) => e.kind === 'truck' && e.date === next.date && (!onlySite || e.site === onlySite)).length : 0
  const free = ops.headcount(state, 'camp')
  return [
    ...(!onlySite && lowest.balance >= 0 ? [{ key: 'cash', tone: 'cash' as const, flag: lowest.day, big: ops.rupees(lowest.balance), text: 'Lowest cash', sub: 'After wages and bills', art: <CashArt />, to: { kind: 'cash' } as Sheet }] : []),
    ...(slow && slow.p.behind > 0 ? [{ key: 'slow', tone: 'site' as const, flag: slow.s.name, big: `${slow.p.behind}%`, text: 'Behind plan', sub: slow.s.project, art: <SitePicture site={slow.s.id} />, to: { kind: 'progress', site: slow.s.id } as Sheet }] : []),
    ...(next ? [{ key: 'truck', tone: 'stock' as const, flag: `${dayName(next.date)} ${Number(next.date.slice(8))}`, big: `${loads} ${loads === 1 ? 'truck' : 'trucks'}`, text: 'Next delivery', sub: '', art: <TruckArt />, to: { kind: 'stock', site: next.site!, item: next.item! } as Sheet }] : []),
    ...(!onlySite ? [{ key: 'free', tone: 'roll' as const, flag: 'Camp', big: `${free} free`, text: 'Can be sent', sub: '', art: <PairPortrait />, to: { kind: 'place', place: 'camp' } as Sheet }] : []),
    ...(!onlySite ? [{ key: 'wages', tone: 'cash' as const, flag: 'Today', big: `₹${(ops.weeklyWages(state) / 1e5).toFixed(2)} L`, text: 'Wages due', sub: '', art: <CashArt />, to: { kind: 'cash' } as Sheet }] : []),
  ]
}

function ComingUp() {
  const { state, open } = useApp()
  return (
    <ul className="coming-up">
      {comingSoon(state).map((e) => {
        const to = eventSheet(e) ?? { kind: 'date' as const, date: e.date }
        return (
          <li key={e.key}><button onClick={() => open(to)}>
            <span className={`day ${e.kind === 'finish' ? 'handover' : ''}`}>{dayName(e.date)}<b>{Number(e.date.slice(8))}</b></span>
            <span><strong>{e.title}</strong><small className={e.kind === 'income' ? 'ok' : ''}>{e.sub}</small></span>
          </button></li>
        )
      })}
    </ul>
  )
}

export function Today({ showWorkers, showCalendar }: { showWorkers: (f: WorkerFilter) => void; showCalendar: () => void }) {
  const { state, open, role, roleSite } = useApp()
  const t = useT()
  const [find, setFind] = useState('')
  const onlySite = role === 'supervisor' ? roleSite : undefined
  const todo = todoList(state, onlySite)
  const filled = [...todo, ...calmList(state, onlySite)].slice(0, 6)
  const tiles = filled.length >= 3 ? filled.slice(0, filled.length - (filled.length % 3)) : filled
  const quick: [IconName, string, Sheet | null][] = [
    ['plus', t('Report'), { kind: 'report' }], ['roll', t('Attendance'), onlySite ? { kind: 'attendance', site: onlySite } : { kind: 'who' }], ['rupee', t('Expense'), { kind: 'expense', site: onlySite }],
    ['truck', t('LateTruck'), { kind: 'late' }], ['calendar', t('Calendar'), null],
  ]
  const sites = ops.sites(state).filter((s) => !onlySite || s.id === onlySite), running = sites.filter((s) => !ops.stopped(state, s.id)).length
  const all = ops.everyone(state).filter((w) => !onlySite || ops.whereIs(state, w) === onlySite)
  const inNow = (tr: Trade) => all.filter((w) => w.trade === tr && ops.isIn(state, w)).length

  return (
    <main className="page home">
      <label className="search">
        <Icon name="search" />
        <input type="search" id="find-any" placeholder={t('SearchAny')} aria-label={t('SearchAny')} value={find} onChange={(e) => setFind(e.target.value)} />
      </label>
      {find.trim() ? <Results text={find.trim().toLowerCase()} /> : (
        <>
          <div className="shortcuts">{quick.map(([icon, label, to]) => <button key={label} onClick={() => (to ? open(to) : showCalendar())}><i><Icon name={icon} /></i>{label}</button>)}</div>

          <section>
            <header>
              <h2>{t('Today')} <span className={`tally ${todo.length ? '' : 'none'}`}>{todo.length ? `${todo.length} ${t('ToFix')}` : t('AllSorted')}</span></h2>
              {todo.length > 0 && <button className="textbtn" onClick={() => open({ kind: 'todo' })}>{t('SeeAll')}</button>}
            </header>
            <ul className="tiles">
              {tiles.map((ti, i) => (
                <li key={ti.key}>
                  <button className={`tile ${ti.tone} ${i === 0 && todo.length > 0 && ti.tone !== 'roll' ? 'loud' : ''}`} onClick={() => open(ti.to)}>
                    <span className="flag">{ti.flag}</span>
                    <b>{ti.big}</b><strong>{ti.text}</strong>
                    <span className="art">{ti.art}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>{t('WhosIn')}</h2>
            <ul className="rounds">
              {TRADES.map((tr) => <li key={tr}><button onClick={() => showWorkers(tr)}><Portrait trade={tr} /><b>{inNow(tr)}</b>{cap(TRADE_NAME[tr][1])}</button></li>)}
              <li><button onClick={() => showWorkers('free')}><PairPortrait /><b>{ops.headcount(state, 'camp')}</b>{t('Free')}</button></li>
              <li><button onClick={() => showWorkers('absent')}><HookPortrait /><b>{all.filter((w) => !ops.isIn(state, w)).length}</b>{t('Absent')}</button></li>
            </ul>
          </section>

          <section>
            <header><h2>{t('ComingUp')}</h2><button className="textbtn" onClick={showCalendar}>{t('Calendar')}</button></header>
            <ComingUp />
          </section>

          <section>
            <h2>{running === sites.length ? running : `${running} / ${sites.length}`} {t('SitesRunning')}</h2>
            <ul className="feed">{sites.map((s) => <li key={s.id}><SiteCard id={s.id} /></li>)}</ul>
          </section>
          <p className="soft end-note">{DATASET_NAME}.</p>
        </>
      )}
    </main>
  )
}

function SiteCard({ id }: { id: SiteId }) {
  const { state, open } = useApp()
  const s = ops.site(state, id)
  const p = ops.project(state, id)
  const trouble = ops.siteDecisions(state, id)
  const first = trouble[0]
  const reported = ops.hasReported(state, id)
  const stop = ops.stopped(state, id)
  const heavy = p.spentPct - p.done > 5
  return (
    <button className="sitecard" onClick={() => open({ kind: 'place', place: id })}>
      <span className="photo">
        <SitePicture site={id} />
        {first ? <span className="ribbon">{first.kind === 'gap' ? `${ops.count(first.short, first.trade)} short` : `${ITEM_NAME[first.item]} running out`}{trouble.length > 1 && <small>and {trouble.length - 1} more</small>}</span>
          : !reported ? <span className="ribbon wait">Attendance not sent</span>
            : stop && <span className="ribbon wait">Stopped, {stop.why.toLowerCase()}</span>}
        <span className="count">{ops.headcount(state, id)} {reported ? 'in' : 'expected'}</span>
      </span>
      <span className="info">
        <span className="title"><strong>{s.name}</strong><b className={p.behind > 3 ? 'slow' : ''}>{p.done}%<span> built</span></b></span>
        <span className="sub"><span>{ops.workToday(state, id)}</span><span>{ops.rupees(ops.wagesAt(state, id))} wages</span></span>
        <span className={`foot ${heavy ? 'bad' : ''}`}>{p.spentPct}% of budget spent{p.behind > 0 ? `, ${p.behind}% behind plan` : p.behind < 0 ? `, ${-p.behind}% ahead of plan` : ', on plan'}</span>
      </span>
    </button>
  )
}

function Results({ text }: { text: string }) {
  const { state, open } = useApp()
  const people = ops.everyone(state).filter((w) => w.name.toLowerCase().includes(text) || TRADE_NAME[w.trade].some((n) => n.startsWith(text)))
  const all = ops.sites(state)
  const sites = all.filter((s) => `${s.name} ${s.project} ${s.today}`.toLowerCase().includes(text))
  const stock = ITEMS.filter((i) => ITEM_NAME[i].toLowerCase().includes(text)).flatMap((item) => all.filter((s) => s.stock[item]).map((s) => ({ s, item })))
  if (!people.length && !sites.length && !stock.length) return <p className="empty">Nothing found. Try a name, a trade, a site or a material.</p>
  return (
    <div className="results">
      {sites.length > 0 && <section><h2>Sites</h2><ul className="list">{sites.map((s) => (
        <li key={s.id}><button onClick={() => open({ kind: 'place', place: s.id })}><span className="main"><b>{s.name}</b><span>{s.project}</span></span><Icon name="next" /></button></li>
      ))}</ul></section>}
      {stock.length > 0 && <section><h2>Material</h2><ul className="list">{stock.map(({ s, item }) => (
        <li key={s.id + item}><button onClick={() => open({ kind: 'stock', site: s.id, item })}><span className="main"><b>{ITEM_NAME[item]}</b><span>{s.name}</span></span><span className="end">{ops.qty(ops.stockAt(state, s.id, item)!.have, item)}</span></button></li>
      ))}</ul></section>}
      {people.length > 0 && <section><h2>Workers <span>{people.length}</span></h2><ul className="list">{people.slice(0, 30).map((w) => {
        const at = ops.whereIs(state, w)
        return <li key={w.id}><button onClick={() => open({ kind: 'person', id: w.id })}><Face worker={w} trade={w.trade} /><span className="main"><b>{w.name}</b><span>{cap(TRADE_NAME[w.trade][0])}, {at === 'camp' ? 'labour camp' : ops.site(state, at).name}</span></span>{!ops.isIn(state, w) && <span className="end"><em className="bad">Absent</em></span>}</button></li>
      })}</ul></section>}
    </div>
  )
}

/** The full list behind "See all". */
export function TodoSheet() {
  const { state, open, role, roleSite } = useApp()
  const list = todoList(state, role === 'supervisor' ? roleSite : undefined)
  return (
    <>
      <h2>{list.length ? `${list.length} to sort out` : 'All sorted'}</h2>
      <ul className="list menu">
        {list.map((t) => (
          <li key={t.key}><button onClick={() => open(t.to)}><span className={`mini ${t.tone}`}>{t.art}</span><span className="main"><b>{t.text}, {t.big}</b><span>{t.flag}. {t.sub}</span></span><Icon name="next" /></button></li>
        ))}
      </ul>
    </>
  )
}
