import { useState, type ReactNode } from 'react'
import { ITEMS, ITEM_NAME, SITES, TRADES, TRADE_NAME, type Trade } from './data'
import { CashArt, ClipboardArt, HookPortrait, ItemArt, PairPortrait, Portrait, Scene, WorkerArt } from './Art'
import { Hat } from './Hat'
import { Icon, type IconName } from './Icon'
import * as ops from './ops'
import { cap, useApp, type Sheet } from './shared'
import type { WorkerFilter } from './Workers'

interface Todo { key: string; tone: 'people' | 'stock' | 'roll' | 'cash'; flag: string; big: string; text: string; sub: string; art: ReactNode; to: Sheet }

/** Everything waiting for a decision, most costly first. */
export function todoList(state: ops.State): Todo[] {
  const list: Todo[] = ops.decisions(state).map((d) => {
    if (d.kind === 'cash') return { key: 'cash', tone: 'cash', flag: d.day, big: ops.rupees(d.short), text: 'Cash short', sub: 'Bills due first', art: <CashArt />, to: { kind: 'cash' } }
    const s = ops.site(d.site)
    if (d.kind === 'gap') return { key: d.site + d.trade, tone: 'people', flag: s.name, big: `${d.short} short`, text: cap(TRADE_NAME[d.trade][d.short === 1 ? 0 : 1]), sub: s.today, art: <WorkerArt trade={d.trade} />, to: { kind: 'place', place: d.site } }
    return { key: d.site + d.item, tone: 'stock', flag: s.name, big: ops.qty(d.short, d.item), text: `${ITEM_NAME[d.item]} short`, sub: `Truck ${cap(ops.stockAt(state, d.site, d.item)!.truck)}`, art: <ItemArt item={d.item} />, to: { kind: 'stock', site: d.site, item: d.item } }
  })
  const unsent: Todo[] = SITES.filter((s) => !ops.hasReported(state, s.id)).map((s) => ({
    key: `${s.id}-roll`, tone: 'roll', flag: s.name, big: `${ops.everyone(state).filter((w) => ops.whereIs(state, w) === s.id).length} to mark`, text: 'Attendance', sub: 'Not sent yet', art: <ClipboardArt />, to: { kind: 'attendance', site: s.id },
  }))
  return [...list, ...unsent]
}

export function Today({ showWorkers }: { showWorkers: (f: WorkerFilter) => void }) {
  const { state, open } = useApp()
  const [find, setFind] = useState('')
  const todo = todoList(state)
  const { lowest } = ops.cashbook(state)
  // Cash is always worth a look, so it fills a free tile.
  const calm: Todo = { key: 'cash', tone: 'cash', flag: lowest.day, big: ops.rupees(lowest.balance), text: 'Lowest cash', sub: 'After wages and bills', art: <CashArt />, to: { kind: 'cash' } }
  const tiles = (todo.length < 4 && lowest.balance >= 0 ? [...todo, calm] : todo).slice(0, 4)
  const quick: [IconName, string, Sheet][] = [
    ['plus', 'Report a change', { kind: 'report' }], ['roll', 'Attendance', { kind: 'who' }], ['rupee', 'Add expense', { kind: 'expense' }],
    ['truck', 'Late delivery', { kind: 'late' }], ['person', 'Add worker', { kind: 'hire' }],
  ]
  const all = ops.everyone(state)
  const inNow = (t: Trade) => all.filter((w) => w.trade === t && ops.isIn(state, w)).length

  return (
    <main className="page home">
      <label className="search">
        <Icon name="search" />
        <input type="search" id="find-any" placeholder="Worker, site or material" aria-label="Find a worker, site or material" value={find} onChange={(e) => setFind(e.target.value)} />
      </label>
      {find.trim() ? <Results text={find.trim().toLowerCase()} /> : (
        <>
          <div className="chips">{quick.map(([icon, label, to]) => <button key={label} onClick={() => open(to)}><Icon name={icon} />{label}</button>)}</div>

          <section>
            <header>
              <h2>{todo.length ? `${todo.length} to sort out today` : 'All sorted for today'}</h2>
              {todo.length > 4 && <button className="textbtn" onClick={() => open({ kind: 'todo' })}>See all</button>}
            </header>
            <ul className="tiles">
              {tiles.map((t, i) => (
                <li key={t.key}>
                  <button className={`tile ${t.tone} ${i === 0 && todo.length > 0 && t.tone !== 'roll' ? 'loud' : ''}`} onClick={() => open(t.to)}>
                    <span className="flag">{t.flag}</span>
                    <b>{t.big}</b><strong>{t.text}</strong><small>{t.sub}</small>
                    <span className="art">{t.art}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>Who's in today</h2>
            <ul className="rounds">
              {TRADES.map((t) => <li key={t}><button onClick={() => showWorkers(t)}><Portrait trade={t} /><b>{inNow(t)}</b>{cap(TRADE_NAME[t][1])}</button></li>)}
              <li><button onClick={() => showWorkers('free')}><PairPortrait /><b>{ops.headcount(state, 'camp')}</b>Free</button></li>
              <li><button onClick={() => showWorkers('absent')}><HookPortrait /><b>{all.filter((w) => !ops.isIn(state, w)).length}</b>Absent</button></li>
            </ul>
          </section>

          <section>
            <h2>{SITES.length} sites running</h2>
            <ul className="feed">{SITES.map((s) => <li key={s.id}><SiteCard id={s.id} /></li>)}</ul>
          </section>
          <p className="soft end-note">Sample contractor data.</p>
        </>
      )}
    </main>
  )
}

function SiteCard({ id }: { id: (typeof SITES)[number]['id'] }) {
  const { state, open } = useApp()
  const s = ops.site(id)
  const p = ops.project(state, id)
  const trouble = ops.siteDecisions(state, id)
  const first = trouble[0]
  const reported = ops.hasReported(state, id)
  const heavy = p.spentPct - p.done > 5
  return (
    <button className="sitecard" onClick={() => open({ kind: 'place', place: id })}>
      <span className="photo">
        <Scene kind={s.kind} done={p.done} />
        {first ? <span className="ribbon">{first.kind === 'gap' ? `${ops.count(first.short, first.trade)} short` : `${ITEM_NAME[first.item]} running out`}{trouble.length > 1 && <small>and {trouble.length - 1} more</small>}</span>
          : !reported && <span className="ribbon wait">Attendance not sent</span>}
        <span className="count">{ops.headcount(state, id)} {reported ? 'in' : 'expected'}</span>
      </span>
      <span className="info">
        <span className="title"><strong>{s.name}</strong><b className={p.behind > 3 ? 'slow' : ''}>{p.done}% built</b></span>
        <span className="sub"><span>{s.today}</span><span>{ops.rupees(ops.wagesAt(state, id))} wages</span></span>
        <span className={`foot ${heavy ? 'bad' : ''}`}>{p.spentPct}% of budget spent{p.behind > 0 ? `, ${p.behind}% behind plan` : p.behind < 0 ? `, ${-p.behind}% ahead of plan` : ', on plan'}</span>
      </span>
    </button>
  )
}

function Results({ text }: { text: string }) {
  const { state, open } = useApp()
  const people = ops.everyone(state).filter((w) => w.name.toLowerCase().includes(text) || TRADE_NAME[w.trade].some((n) => n.startsWith(text)))
  const sites = SITES.filter((s) => `${s.name} ${s.project} ${s.today}`.toLowerCase().includes(text))
  const stock = ITEMS.filter((i) => ITEM_NAME[i].toLowerCase().includes(text)).flatMap((item) => SITES.filter((s) => s.stock[item]).map((s) => ({ s, item })))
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
        return <li key={w.id}><button onClick={() => open({ kind: 'person', id: w.id })}><Hat trade={w.trade} /><span className="main"><b>{w.name}</b><span>{cap(TRADE_NAME[w.trade][0])}, {at === 'camp' ? 'labour camp' : ops.site(at).name}</span></span>{!ops.isIn(state, w) && <span className="end"><em className="bad">Absent</em></span>}</button></li>
      })}</ul></section>}
    </div>
  )
}

/** The full list behind "See all". */
export function TodoSheet() {
  const { state, open } = useApp()
  const list = todoList(state)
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
