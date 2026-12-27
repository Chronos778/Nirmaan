import { useState } from 'react'
import { HAT, TRADES, type PlaceId, type Trade, type Worker } from '../domain/data'
import { useT } from '../services/i18n'
import { Hat } from '../components/Hat'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Face } from '../components/SitePhotos'
import { cap, hour, useApp } from '../app/shared'
import { WIDE } from '../app/view'
import { say, tradeWord } from '../services/words'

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
  // On a computer there's room to show a small team without a click.
  const roomy = all.length <= 30 && window.innerWidth >= WIDE
  const isOpen = (p: PlaceId) => opened[p] ?? roomy
  const togglePlace = (p: PlaceId) => setOpened({ ...opened, [p]: !isOpen(p) })
  const countAt = (p: PlaceId) => all.filter((w) => ops.whereIs(state, w) === p).length

  if (!all.length && role !== 'supervisor') return (
    <div className="paper">
      <div className="firststep">
        <div className="hatline">{TRADES.map((tr) => <Hat key={tr} trade={tr} />)}</div>
        <strong>{say('No workers yet', 'अजून कामगार नाहीत', 'अभी कोई मज़दूर नहीं')}</strong>
        <p>{say('Add each person once with their trade. Attendance and wages are counted from there.', 'प्रत्येक कामगार एकदा जोडा. हजेरी आणि मजुरी आपोआप मोजली जाते.', 'हर मज़दूर को एक बार जोड़ें। हाज़िरी और मज़दूरी अपने आप गिनी जाती है।')}</p>
        <button className="btn go" onClick={() => open({ kind: 'hire' })}>{say('Add a worker', 'कामगार जोडा', 'मज़दूर जोड़ें')}</button>
        <button className="textbtn" onClick={() => open({ kind: 'import' })}>{say('Or import a CSV file', 'किंवा CSV फाईल आयात करा', 'या CSV फ़ाइल आयात करें')}</button>
      </div>
    </div>
  )

  return (
    <>
      <div className="band">
        <p className="figure"><b>{sure}</b><span>{say(`of ${all.length} ${all.length === 1 ? 'worker' : 'workers'}`, `${all.length} पैकी कामगार`, `${all.length} में से मज़दूर`)}<br />{say('confirmed in today', 'आज हजर', 'आज हाज़िर')}</span></p>
        <div className="bandactions">
          <button className="onsea" onClick={() => open({ kind: 'register' })}><Icon name="calendar" />{say('Past attendance', 'मागील हजेरी', 'पिछली हाज़िरी')}</button>
          {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'import' })}>{say('Import CSV', 'CSV आयात', 'CSV आयात')}</button>}
          {role !== 'supervisor' && <button className="onsea main" onClick={() => open({ kind: 'hire' })}><Icon name="plus" />{t('Add')}</button>}
        </div>
      </div>
      <div className="paper">
        {waiting.map((s) => (
          <div key={s.id} className="nudge">
            <p><strong>{say(`${s.name} hasn't sent attendance`, `${s.name} ची हजेरी आली नाही`, `${s.name} की हाज़िरी नहीं आई`)}</strong>{say(`${countAt(s.id)} ${countAt(s.id) === 1 ? 'worker' : 'workers'} to mark`, `${countAt(s.id)} कामगारांची हजेरी बाकी`, `${countAt(s.id)} मज़दूरों की हाज़िरी बाकी`)}</p>
            <button className="btn small" onClick={() => open({ kind: 'attendance', site: s.id })}>{say('Mark', 'लावा', 'लगाएं')}</button>
          </div>
        ))}
        <label className="search">
          <Icon name="search" />
          <input type="search" id="find-worker" placeholder={t('FindName')} aria-label={t('FindName')} value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <div className="hatrow" role="group" aria-label="Filter by trade">
          {TRADES.map((t) => (
            <button key={t} aria-pressed={trade === t} aria-label={`${cap(tradeWord(t, true))}, ${all.filter((w) => has(w, t)).length}`} onClick={() => setTrade(trade === t ? null : t)}>
              <Hat trade={t} /><b>{all.filter((w) => has(w, t)).length}</b><span>{cap(tradeWord(t, true))}</span>
            </button>
          ))}
        </div>
        {role !== 'supervisor' && visiblePlaces.filter((p) => p !== 'camp' || countAt(p)).length > 1 && (
          <div className="sitebar" role="group" aria-label="Filter by site">
            <button aria-pressed={placePick === 'all'} onClick={() => setPlacePick('all')}>{t('All')} <span>{all.length}</span></button>
            {visiblePlaces.filter((p) => p !== 'camp' || countAt(p)).map((p) => (
              <button key={p} aria-pressed={placePick === p} onClick={() => setPlacePick(placePick === p ? 'all' : p)}>
                {p === 'camp' ? say("Camp", 'कॅम्प', 'कैंप') : ops.site(state, p).name} <span>{countAt(p)}</span>
              </button>
            ))}
          </div>
        )}
        {only && <button className="filter" onClick={() => setOnly(null)}>{only === 'free' ? say("Free today", 'आज मोकळे', 'आज खाली') : say("Absent today", 'आज गैरहजर', 'आज गैरहाज़िर')}<Icon name="close" /></button>}
        {!shown.length && <p className="empty">{all.length ? say("Nobody matches. Clear the name or the filter.", 'कोणी सापडले नाही. नाव किंवा फिल्टर काढा.', 'कोई नहीं मिला। नाम या फ़िल्टर हटाएं।') : say("Nobody is at your site today. The office sends people here.", 'आज तुमच्या साईटवर कोणी नाही. ऑफिस माणसे पाठवते.', 'आज आपकी साइट पर कोई नहीं है। ऑफिस लोग भेजता है।')}</p>}
        <div className="roll compactroll">
          {visiblePlaces.map((p) => (
            <Group
              key={p}
              place={p}
              list={shown.filter((w) => ops.whereIs(state, w) === p)}
              expanded={filtering || isOpen(p)}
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
  const label = place === 'camp' ? say("Labour camp", 'कामगार कॅम्प', 'मज़दूर कैंप') : ops.site(state, place).name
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
              <span className="soft">{list.filter((w) => ops.isIn(state, w)).length} {say('in', 'हजर', 'हाज़िर')}, {absent} {t('Absent').toLowerCase()}</span>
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
                ? { text: ops.isLeaving(state, w) ? say("Left", 'सोडले', 'चले गए') : t('Absent'), cls: 'bad' }
                : move
                  ? { text: say(`Due ${hour(move.arrives)}`, `${hour(move.arrives)} ला येणार`, `${hour(move.arrives)} पर आएंगे`), cls: 'way' }
                  : (status === 'half' || ot > 0)
                    ? { text: `${status === 'half' ? t('HalfDay') : ''}${status === 'half' && ot > 0 ? ' · ' : ''}${ot > 0 ? `+${ot}h` : ''}`, cls: 'note' }
                    : null
              return (
                <li key={w.id}>
                  <button className={`wcard ${here ? '' : 'away'}`} onClick={() => open({ kind: 'person', id: w.id })}>
                    <Face worker={w} trade={w.trade} />
                    <span className="wmeta">
                      <b>{w.name}</b>
                      <small>{cap(tradeWord(w.trade))}{` · ${hidePay ? `${ops.daysWorked(state, w)} ${say(ops.daysWorked(state, w) === 1 ? 'day' : 'days', 'दिवस', 'दिन')}` : ops.rupees(ops.weekPay(state, w))}`}</small>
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
