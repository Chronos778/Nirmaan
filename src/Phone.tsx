import { useLayoutEffect, useRef, useState } from 'react'
import { ITEM_NAME, NOW, TRADES, type PlaceId } from './data'
import * as ops from './ops'
import { Hat } from './Hat'
import { Icon } from './Icon'
import { NORTH_FIRST, PhoneMap, type Rows } from './PhoneMap'
import { AppProvider, Drawer, Plate, useApp } from './shared'
import { SheetBody } from './sheets'
import { Workers } from './Workers'
import { Sites } from './Sites'
import { Stock } from './Stock'
import { Money } from './Money'
import './phone.css'

export const TABS = ['Today', 'Workers', 'Sites', 'Stock', 'Money'] as const
export type Tab = (typeof TABS)[number]

export const Phone = () => <AppProvider><Shell /></AppProvider>

function Shell() {
  const [tab, setTab] = useState<Tab>('Today')
  const { sheet, state } = useApp()
  const cement = ops.siteDecisions(state).filter((d) => d.kind === 'stock').length
  const broke = ops.decisions(state).some((d) => d.kind === 'cash')
  return (
    <div className="phone">
      <header className="ptop">
        {tab === 'Today' ? <span className="pbrand">NirmaanOps</span> : <h1>{tab}</h1>}
        <span>Sat 26 Dec, {ops.clock(NOW)}</span>
      </header>
      {tab === 'Today' && <Today />}
      {tab === 'Workers' && <main className="page"><Workers /></main>}
      {tab === 'Sites' && <main className="page"><Sites /></main>}
      {tab === 'Stock' && <main className="page"><Stock /></main>}
      {tab === 'Money' && <main className="page"><Money /></main>}
      <News />
      <nav className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <button key={t} aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>
            <span><TabIcon tab={t} />{((t === 'Stock' && cement > 0) || (t === 'Money' && broke)) && <i className="dot" aria-label="needs attention" />}</span>{t}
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

function Today() {
  const { state, trip, open } = useApp()
  const stage = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState<Rows | null>(null)
  const { rows: cash, lowest } = ops.cashbook(state)
  const wages = cash.filter((r) => r.inDays === 0).at(-1)!
  const todo = ops.decisions(state).length

  // Read where each row landed, so the map can put its stations level with them.
  useLayoutEffect(() => {
    const el = stage.current!
    const read = () => {
      const list = el.querySelector<HTMLElement>('.places')!
      const y = Object.fromEntries([...list.children].map((li, i) => {
        const row = li as HTMLElement
        return [NORTH_FIRST[i], row.offsetTop + row.offsetHeight / 2]
      })) as Record<PlaceId, number>
      const next = { width: el.clientWidth, height: el.clientHeight, strip: list.offsetLeft + parseFloat(getComputedStyle(list).paddingLeft), y }
      setRows((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next))
    }
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    for (const li of el.querySelectorAll('.places > li')) watch.observe(li)
    return () => watch.disconnect()
  }, [])

  return (
    <main className="today">
      <div className="band">
        {todo ? <p className="figure"><b>{todo}</b><span>{todo === 1 ? 'problem' : 'problems'}<br />to fix today</span></p>
          : <p className="figure words"><b>Nothing to fix</b><span>People, stock and cash are covered</span></p>}
        <button className="onsea" aria-label="Report a change" onClick={() => open({ kind: 'report' })}><Icon name="plus" />Report</button>
      </div>
      <div className="stage" ref={stage}>
        {rows && <PhoneMap state={state} trip={trip} rows={rows} />}
        <ul className="places">{NORTH_FIRST.map((p) => <li key={p}><Spot place={p} /></li>)}</ul>
      </div>
      <button className="strip" onClick={() => open({ kind: 'cash' })}>
        <span>Cash after wages<strong>{ops.rupees(wages.balance)}</strong></span>
        <span className={lowest.balance < 0 ? 'bad' : ''}>{lowest.balance < 0 ? `Runs out ${lowest.day}` : `Lowest, ${lowest.day}`}<strong>{ops.rupees(lowest.balance)}</strong></span>
        <Icon name="next" />
      </button>
    </main>
  )
}

/** Only a site with a problem gets a card. The rest are one quiet line. */
function Spot({ place }: { place: PlaceId }) {
  const { state, open } = useApp()
  const go = () => open({ kind: 'place', place })
  if (place === 'camp') {
    const crew = TRADES.flatMap((t) => ops.crewAt(state, 'camp', t))
    return (
      <button className="spot" onClick={go} aria-label={`Labour camp, ${crew.length} free`}>
        <Plate site="camp" />
        {crew.length ? <span className="minihats">{crew.slice(0, 4).map((c) => <Hat key={c.worker.id} trade={c.as} />)}</span> : <span className="say">Empty</span>}
      </button>
    )
  }
  const trouble = ops.siteDecisions(state, place)
  const first = trouble[0]
  if (!first) {
    return (
      <button className="spot" onClick={go}>
        <Plate site={place} />
        <span className="say">{ops.hasReported(state, place) ? `${ops.headcount(state, place)} in` : 'Not reported'}</span>
      </button>
    )
  }
  return (
    <button className="spot hot" onClick={go}>
      <Plate site={place} />
      <strong>{first.kind === 'gap' ? `${ops.count(first.short, first.trade)} short` : `${ITEM_NAME[first.item]} running out`}</strong>
      <span className="say">{trouble.length > 1 ? `and ${trouble.length - 1} more to fix` : ops.site(place).today}</span>
      <Icon name="next" />
    </button>
  )
}

export function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg viewBox="0 0 28 24" aria-hidden="true">
      {tab === 'Today' && <><path d="M14 1v22" /><circle cx="14" cy="6.500" r="3.500" className="fill" /><circle cx="14" cy="17.500" r="3.500" className="fill" /></>}
      {tab === 'Workers' && <path d="M5 17C5 9 9 4.500 14 4.500S23 9 23 17M2 18.500h24M11.500 17V4.500h5V17" />}
      {tab === 'Sites' && <path d="M3 22h22M6 22V9h9v13M15 22V3h7v19M9 13h3M9 17h3M18 7h1M18 11h1M18 15h1" />}
      {tab === 'Stock' && <path d="M6 4h16l-1.500 4L22 21H6L7.500 8ZM7.500 8h13" />}
      {tab === 'Money' && <path d="M8 4h12M8 9h12M8 4h4.500a5 5 0 0 1 0 10H8l8.500 7.500" />}
    </svg>
  )
}
