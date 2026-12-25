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
  const { state, open, role, me } = useApp()
  const [find, setFind] = useState('')
  const [only, setOnly] = useState<'free' | 'absent' | null>(start === 'free' || start === 'absent' ? start : null)
  const [trade, setTrade] = useState<Trade | null>(start === 'free' || start === 'absent' ? null : start)
  const visiblePlaces = ops.places(state).filter((p) => role !== 'supervisor' || me.sites.includes(p))
  const all = ops.everyone(state).filter((w) => role !== 'supervisor' || me.sites.includes(ops.whereIs(state, w)))
  const has = (w: Worker, t: Trade) => w.trade === t || w.also === t
  const text = find.trim().toLowerCase()
  const shown = all.filter((w) => (only !== 'free' || (ops.isIn(state, w) && ops.whereIs(state, w) === 'camp')) && (only !== 'absent' || !ops.isIn(state, w)) && (!trade || has(w, trade)) && (!text || w.name.toLowerCase().includes(text)))
  const waiting = ops.sites(state).filter((s) => (role !== 'supervisor' || me.sites.includes(s.id)) && !ops.hasReported(state, s.id))
  const sure = all.filter((w) => ops.isIn(state, w) && (ops.whereIs(state, w) === 'camp' || ops.hasReported(state, ops.whereIs(state, w) as string))).length

  return (
    <>
      <div className="band">
        <p className="figure"><b>{sure}</b><span>of {all.length} {all.length === 1 ? 'worker' : 'workers'}<br />confirmed in today</span></p>
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'hire' })}><Icon name="plus" />Add</button>}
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
        {!shown.length && <p className="empty">{all.length ? 'Nobody matches. Clear the name or the filter.' : role === 'supervisor' ? 'Nobody is at your site today. The office sends people here.' : 'No workers yet. Tap Add to put the first one on the list.'}</p>}
        <div className="roll">
          {visiblePlaces.map((p) => <Group key={p} place={p} list={shown.filter((w) => ops.whereIs(state, w) === p)} />)}
        </div>
      </div>
    </>
  )
}

function Group({ place, list }: { place: PlaceId; list: Worker[] }) {
  const { state, open, money } = useApp()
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
          const status = ops.statusOf(state, w)
          const ot = ops.otOf(state, w)
          const here = status !== 'absent'
          return (
            <li key={w.id}>
              <button className={here ? '' : 'away'} onClick={() => open({ kind: 'person', id: w.id })}>
                <Face worker={w} trade={w.trade} />
                <span className="main">
                  <b>{w.name}</b>
                  <span>{cap(TRADE_NAME[w.trade][0])}{w.also && ` and ${TRADE_NAME[w.also][0]}`}</span>
                </span>
                <span className="end">
                  {money ? ops.rupees(ops.weekPay(state, w)) : `${ops.daysWorked(state, w)} ${ops.daysWorked(state, w) === 1 ? 'day' : 'days'}`}
                  {!here ? <em className="bad">{ops.isLeaving(state, w) ? 'Left' : 'Absent'}</em> : move ? <em className="way">Due {hour(move.arrives)}</em> : (status === 'half' || ot > 0) ? <em>{status === 'half' ? 'Half day' : ''}{status === 'half' && ot > 0 ? ', ' : ''}{ot > 0 ? `+${ot}h OT` : ''}</em> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
