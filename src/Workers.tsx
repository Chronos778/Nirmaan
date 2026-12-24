import { useState } from 'react'
import { TRADES, TRADE_NAME, type PlaceId, type Trade, type Worker } from './data'
import { Hat } from './Hat'
import { Icon } from './Icon'
import * as ops from './ops'
import { Face } from './SitePhotos'
import { cap, hour, useApp } from './shared'

/** A trade, or one of the two groups the home screen links to. */
export type WorkerFilter = Trade | 'free' | 'absent' | null

export function Workers({ start = null }: { start?: WorkerFilter }) {
  const { state, open } = useApp()
  const [find, setFind] = useState('')
  const [only, setOnly] = useState<'free' | 'absent' | null>(start === 'free' || start === 'absent' ? start : null)
  const [trade, setTrade] = useState<Trade | null>(start === 'free' || start === 'absent' ? null : start)
  const all = ops.everyone(state)
  const has = (w: Worker, t: Trade) => w.trade === t || w.also === t
  const text = find.trim().toLowerCase()
  const shown = all.filter((w) => (only !== 'free' || (ops.isIn(state, w) && ops.whereIs(state, w) === 'camp')) && (only !== 'absent' || !ops.isIn(state, w)) && (!trade || has(w, trade)) && (!text || w.name.toLowerCase().includes(text)))
  const waiting = ops.sites(state).filter((s) => !ops.hasReported(state, s.id))
  const sure = all.filter((w) => ops.isIn(state, w) && (w.place === 'camp' || ops.hasReported(state, w.place))).length

  return (
    <>
      <div className="band">
        <p className="figure"><b>{sure}</b><span>of {all.length} workers<br />confirmed in today</span></p>
        <button className="onsea" onClick={() => open({ kind: 'hire' })}><Icon name="plus" />Add</button>
      </div>
      <div className="paper">
        {waiting.map((s) => (
          <div key={s.id} className="nudge">
            <p><strong>{s.name} hasn't sent attendance</strong>{all.filter((w) => ops.whereIs(state, w) === s.id).length} workers to mark</p>
            <button className="btn small" onClick={() => open({ kind: 'attendance', site: s.id })}>Mark</button>
          </div>
        ))}
        <label className="search">
          <Icon name="search" />
          <input type="search" id="find-worker" placeholder="Find a name" aria-label="Find a name" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <div className="hatrow" role="group" aria-label="Filter by trade">
          {TRADES.map((t) => (
            <button key={t} aria-pressed={trade === t} aria-label={`${cap(TRADE_NAME[t][1])}, ${all.filter((w) => has(w, t)).length}`} onClick={() => setTrade(trade === t ? null : t)}>
              <Hat trade={t} /><b>{all.filter((w) => has(w, t)).length}</b><span>{cap(TRADE_NAME[t][1])}</span>
            </button>
          ))}
        </div>
        {only && <button className="filter" onClick={() => setOnly(null)}>{only === 'free' ? 'Free today' : 'Absent today'}<Icon name="close" /></button>}
        {!shown.length && <p className="empty">Nobody matches. Clear the name or the filter.</p>}
        <div className="roll">
          {ops.places(state).map((p) => <Group key={p} place={p} list={shown.filter((w) => ops.whereIs(state, w) === p)} />)}
        </div>
      </div>
    </>
  )
}

function Group({ place, list }: { place: PlaceId; list: Worker[] }) {
  const { state, open } = useApp()
  if (!list.length) return null
  return (
    <section>
      <header>
        <h2>{place === 'camp' ? 'Labour camp' : ops.site(state, place).name} <span>{list.length}</span></h2>
        {place !== 'camp' && <button className="textbtn" onClick={() => open({ kind: 'attendance', site: place })}>Attendance</button>}
      </header>
      <ul className="list">
        {list.map((w) => {
          const move = ops.moveFor(state, w.id)
          const here = ops.isIn(state, w)
          return (
            <li key={w.id}>
              <button className={here ? '' : 'away'} onClick={() => open({ kind: 'person', id: w.id })}>
                <Face worker={w} trade={w.trade} />
                <span className="main">
                  <b>{w.name}</b>
                  <span>{cap(TRADE_NAME[w.trade][0])}{w.also && ` and ${TRADE_NAME[w.also][0]}`}</span>
                </span>
                <span className="end">
                  {ops.rupees(ops.weekPay(state, w))}
                  {!here ? <em className="bad">Absent</em> : move && <em className="way">Due {hour(move.arrives)}</em>}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
