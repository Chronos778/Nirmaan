import { useState } from 'react'
import { HAT, TRADES, TRADE_NAME, type PlaceId, type Trade, type Worker } from './data'
import { useT } from './i18n'
import { Hat } from './Hat'
import { Icon } from './Icon'
import * as ops from './ops'
import { Face } from './SitePhotos'
import { cap, hour, useApp } from './shared'

/** A trade, or one of the two groups the home screen links to. */
export type WorkerFilter = Trade | 'free' | 'absent' | null

export function Workers({ start = null }: { start?: WorkerFilter }) {
  const { state, open, role, me, money } = useApp()
  const t = useT()
  const [find, setFind] = useState('')
  const [only, setOnly] = useState<'free' | 'absent' | null>(start === 'free' || start === 'absent' ? start : null)
  const [trade, setTrade] = useState<Trade | null>(start === 'free' || start === 'absent' ? null : start)
  const [placePick, setPlacePick] = useState<PlaceId | 'all'>('all')
  const [opened, setOpened] = useState<Record<string, boolean>>({})

  const visiblePlaces = ops.places(state).filter((p) => role !== 'supervisor' || me.sites.includes(p))
  const all = ops.everyone(state).filter((w) => role !== 'supervisor' || me.sites.includes(ops.whereIs(state, w)))
  const has = (w: Worker, t: Trade) => w.trade === t || w.also === t
  const text = find.trim().toLowerCase()
  const filtering = !!text || !!trade || !!only || placePick !== 'all' || role === 'supervisor'
  const shown = all.filter((w) =>
    (placePick === 'all' || ops.whereIs(state, w) === placePick)
    && (only !== 'free' || (ops.isIn(state, w) && ops.whereIs(state, w) === 'camp'))
    && (only !== 'absent' || !ops.isIn(state, w))
    && (!trade || has(w, trade))
    && (!text || w.name.toLowerCase().includes(text)),
  )
  const waiting = ops.sites(state).filter((s) => (role !== 'supervisor' || me.sites.includes(s.id)) && !ops.hasReported(state, s.id))
  const sure = all.filter((w) => ops.isIn(state, w) && (ops.whereIs(state, w) === 'camp' || ops.hasReported(state, ops.whereIs(state, w) as string))).length
  const togglePlace = (p: PlaceId) => setOpened((prev) => ({ ...prev, [p]: !prev[p] }))
  const countAt = (p: PlaceId) => all.filter((w) => ops.whereIs(state, w) === p).length

  return (
    <>
      <div className="band">
        <p className="figure"><b>{sure}</b><span>of {all.length} {all.length === 1 ? 'worker' : 'workers'}<br />confirmed in today</span></p>
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'hire' })}><Icon name="plus" />{t('Add')}</button>}
      </div>
      <div className="paper">
        {waiting.map((s) => (
          <div key={s.id} className="nudge">
            <p><strong>{s.name} hasn't sent attendance</strong>{countAt(s.id)} {countAt(s.id) === 1 ? 'worker' : 'workers'} to mark</p>
            <button className="btn small" onClick={() => open({ kind: 'attendance', site: s.id })}>Mark</button>
          </div>
        ))}
        <label className="search">
          <Icon name="search" />
          <input type="search" id="find-worker" placeholder={t('FindName')} aria-label={t('FindName')} value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <div className="hatrow" role="group" aria-label="Filter by trade">
          {TRADES.map((t) => (
            <button key={t} aria-pressed={trade === t} aria-label={`${cap(TRADE_NAME[t][1])}, ${all.filter((w) => has(w, t)).length}`} onClick={() => setTrade(trade === t ? null : t)}>
              <Hat trade={t} /><b>{all.filter((w) => has(w, t)).length}</b><span>{cap(TRADE_NAME[t][1])}</span>
            </button>
          ))}
        </div>
        {role !== 'supervisor' && (
          <div className="sitebar" role="group" aria-label="Filter by site">
            <button aria-pressed={placePick === 'all'} onClick={() => setPlacePick('all')}>{t('All')} <span>{all.length}</span></button>
            {visiblePlaces.map((p) => (
              <button key={p} aria-pressed={placePick === p} onClick={() => setPlacePick(placePick === p ? 'all' : p)}>
                {p === 'camp' ? 'Camp' : ops.site(state, p).name} <span>{countAt(p)}</span>
              </button>
            ))}
          </div>
        )}
        {only && <button className="filter" onClick={() => setOnly(null)}>{only === 'free' ? 'Free today' : 'Absent today'}<Icon name="close" /></button>}
        {!shown.length && <p className="empty">{all.length ? 'Nobody matches. Clear the name or the filter.' : role === 'supervisor' ? 'Nobody is at your site today. The office sends people here.' : 'No workers yet. Tap Add to put the first one on the list.'}</p>}
        <div className="roll compactroll">
          {visiblePlaces.map((p) => (
            <Group
              key={p}
              place={p}
              list={shown.filter((w) => ops.whereIs(state, w) === p)}
              expanded={filtering || !!opened[p]}
              onToggle={() => togglePlace(p)}
              hidePay={!money}
            />
          ))}
        </div>
      </div>
    </>
  )
}

function Group({ place, list, expanded, onToggle, hidePay }: { place: PlaceId; list: Worker[]; expanded: boolean; onToggle: () => void; hidePay: boolean }) {
  const { state, open } = useApp()
  const t = useT()
  if (!list.length) return null
  const label = place === 'camp' ? 'Labour camp' : ops.site(state, place).name
  const absent = list.filter((w) => !ops.isIn(state, w)).length
  const unsent = place !== 'camp' && !ops.hasReported(state, place)
  const pay = list.reduce((n, w) => n + ops.weekPay(state, w), 0)
  const tradeCounts = TRADES.map((t) => ({ t, n: list.filter((w) => w.trade === t).length })).filter((x) => x.n > 0)

  return (
    <section className={`siteacc ${expanded ? 'open' : ''}`}>
      <div className="siteacc-head">
        <button className="siteacc-toggle" aria-expanded={expanded} onClick={onToggle}>
          <span className="siteacc-main">
            <span className="siteacc-title">
              <strong>{label}</strong>
              <span className="siteacc-count">{list.length}</span>
              {absent > 0 ? <em className="bad">{absent} {t('Absent').toLowerCase()}</em> : unsent ? <em className="way">{t('Pending')}</em> : <em className="ok">{t('AllIn')}</em>}
            </span>
            <span className="siteacc-dots" aria-hidden="true">
              {tradeCounts.map(({ t, n }) => (
                <span key={t} className="tdot"><i style={{ background: HAT[t] }} />{n}</span>
              ))}
            </span>
          </span>
          {!hidePay && <span className="siteacc-pay">{ops.rupees(pay)}</span>}
          <span className="siteacc-chev" aria-hidden="true"><Icon name="next" /></span>
        </button>
      </div>
      {expanded && (
        <div className="siteacc-body">
          {place !== 'camp' && (
            <div className="siteacc-actions">
              <span className="soft">{list.filter((w) => ops.isIn(state, w)).length} in · {absent} absent</span>
              <button className="textbtn" onClick={() => open({ kind: 'attendance', site: place })}>{t('MarkAttendance')}</button>
            </div>
          )}
          <ul className="workergrid">
            {list.map((w) => {
              const move = ops.moveFor(state, w.id)
              const status = ops.statusOf(state, w)
              const ot = ops.otOf(state, w)
              const here = status !== 'absent'
              const badge = !here
                ? { text: ops.isLeaving(state, w) ? 'Left' : 'Absent', cls: 'bad' }
                : move
                  ? { text: `Due ${hour(move.arrives)}`, cls: 'way' }
                  : (status === 'half' || ot > 0)
                    ? { text: `${status === 'half' ? 'Half' : ''}${status === 'half' && ot > 0 ? ' · ' : ''}${ot > 0 ? `+${ot}h` : ''}`, cls: 'note' }
                    : null
              return (
                <li key={w.id}>
                  <button className={`wcard ${here ? '' : 'away'}`} onClick={() => open({ kind: 'person', id: w.id })}>
                    <Face worker={w} trade={w.trade} />
                    <span className="wmeta">
                      <b>{w.name}</b>
                      <small>{cap(TRADE_NAME[w.trade][0])}{` · ${hidePay ? `${ops.daysWorked(state, w)} ${ops.daysWorked(state, w) === 1 ? 'day' : 'days'}` : ops.rupees(ops.weekPay(state, w))}`}</small>
                      {badge && <em className={badge.cls}>{badge.text}</em>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
