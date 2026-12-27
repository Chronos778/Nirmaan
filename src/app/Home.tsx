import { useState, type DragEvent } from 'react'
import { DATASET_NAME, ITEM_NAME, TRADES, TRADE_NAME, type PlaceId, type SiteId, type Trade, type Worker } from '../domain/data'
import { useT } from '../services/i18n'
import * as ops from '../domain/ops'
import { Hat } from '../components/Hat'
import { LineMap } from '../maps/LineMap'
import { Overview, SetUp, type Links } from '../pages/Overview'
import { News } from './Phone'
import { isStation, nearLine } from '../maps/spot'
import { Bars, cap, useApp } from './shared'
import { NoSites } from '../pages/Sites'
import { Tray } from './Tray'
import { amountOf, dayWord, itemWord, people, say, tradeWord } from '../services/words'

type Look = 'overview' | 'board'
const LOOK = 'nirmaan-today'
const lastLook = () => { try { return localStorage.getItem(LOOK) as Look | null } catch { return null } }
/** The drawn map only covers Virar to Dahanu, so it's shown when every site is known to be there. */
const onTheLine = (state: ops.State) => ops.sites(state).every((s) => (s.spot ? nearLine(s.spot) : isStation(s.name)))

export function Home(links: Links) {
  const { state, trip, act: commit, undo, open, role, me } = useApp()
  const t = useT()
  const [picked, setPicked] = useState<number | null>(null)
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState<SiteId | null>(null)
  const [issuesOnly, setIssuesOnly] = useState(false)
  const [look, setLook] = useState(lastLook)

  // An empty camp is nothing to look at.
  const allPlaces = ops.places(state).filter((p) => (p === 'camp' ? role !== 'supervisor' && ops.headcount(state, p) > 0 : role !== 'supervisor' || me.sites.includes(p)))
  const siteCount = allPlaces.filter((p) => p !== 'camp').length
  // Someone else may have taken this person off the list, or sent them, since they were picked up.
  const worker = (picked !== null && ops.person(state, picked)) || null
  const at = worker && ops.whereIs(state, worker)
  const letGo = () => { setPicked(null); setOver(null); setDragging(false) }

  const act = (next: ops.State) => { commit(next); letGo() }
  const send = (to: SiteId) => { if (worker && at !== to && ops.canMove(state, worker)) act(ops.tryMove(state, worker.id, to).after) }
  const todo = ops.siteDecisions(state)
  const hasIssue = (p: PlaceId) => p !== 'camp' && (todo.some((d) => d.site === p) || !ops.hasReported(state, p) || !!ops.stopped(state, p))
  const issueCount = allPlaces.filter(hasIssue).length
  // Once the last problem is fixed the filter goes away, so every site comes back.
  const places = issuesOnly && issueCount ? allPlaces.filter((p) => p === 'camp' || hasIssue(p)) : allPlaces
  if (!siteCount) return <main className="page p-start"><h1>{t('Today')}</h1><div className="paper"><NoSites /></div>{role !== 'supervisor' && <SetUp all />}</main>

  const map = onTheLine(state)
  // The board compares sites side by side, so it takes two.
  const shown: Look = siteCount < 2 ? 'overview' : look ?? 'overview'
  const show = (v: Look) => { setLook(v); try { localStorage.setItem(LOOK, v) } catch { /* private window */ } }
  const tools = (
    <>
      {siteCount > 1 && (
        <div className="boardfilter" role="group" aria-label="View">
          <button aria-pressed={shown === 'overview'} onClick={() => show('overview')}>{say('Overview', 'आढावा', 'सारांश')}</button>
          <button aria-pressed={shown === 'board'} onClick={() => show('board')}>{say('Board', 'बोर्ड', 'बोर्ड')}</button>
        </div>
      )}
      <button className="boardfilter-share" onClick={() => open({ kind: 'summary' })}>{t('ShareSummary')}</button>
    </>
  )
  if (shown === 'overview') return <><Overview {...links} tools={tools} /><News /></>

  return (
    <main className={`boardpage ${map ? 'withmap' : ''}`}>
      <div className="pagehead">
        <h1>{t('Today')}</h1>
        <div className="boardtools">
        {role !== 'supervisor' && issueCount === 0 && (
          <span className="runwaypill ok">{t('AllSorted')}</span>
        )}
        {role !== 'supervisor' && issueCount > 0 && issueCount < siteCount && (
          <div className="boardfilter" role="group" aria-label="Filter board sites">
            <button aria-pressed={!issuesOnly} onClick={() => setIssuesOnly(false)}>{t('AllSites')} <span>{siteCount}</span></button>
            <button aria-pressed={issuesOnly} onClick={() => setIssuesOnly(true)}>{t('NeedsFix')} <span>{issueCount}</span></button>
          </div>
        )}
        {tools}
        </div>
      </div>
      <nav className="jump" aria-label="Go to site">
        {places.map((p) => {
          const n = todo.filter((d) => d.site === p).length
          return (
            <button key={p} onClick={() => document.getElementById(`at-${p}`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })}>
              {p === 'camp' ? say("Camp", 'कॅम्प', 'कैंप') : ops.site(state, p).name}{n > 0 && <b>{n}</b>}
            </button>
          )
        })}
      </nav>
      <div className="scroller">
        <div className="coast" style={{ minWidth: places.length * 184 }}>
          {map && <LineMap state={state} trip={trip} columns={places} route={at && over ? { from: at, to: over } : null} />}
          <div className="columns" style={{ gridTemplateColumns: `repeat(${places.length}, minmax(0, ${map ? '1fr' : '400px'}))` }}>
            {places.map((p) => (
              <Column
                key={p} place={p} state={state} act={act} worker={worker} dragging={dragging} over={over === p}
                pick={(id) => setPicked(id === picked ? null : id)}
                startDrag={(id) => { setPicked(id); setDragging(true) }}
                endDrag={() => { if (dragging) letGo() }}
                hover={(on) => setOver(on && p !== 'camp' && p !== at ? p : null)}
                drop={() => { if (p !== 'camp') send(p) }}
              />
            ))}
          </div>
          <p className="credit">{DATASET_NAME && `${DATASET_NAME}. `}{map && 'Approximate train times. Map © OpenStreetMap contributors.'}</p>
        </div>
      </div>
      {role !== 'supervisor' && <Tray state={state} worker={dragging ? null : worker} send={send} hover={setOver} close={letGo} undo={undo} money={() => open({ kind: 'cash' })} />}
    </main>
  )
}

interface ColumnProps {
  place: PlaceId; state: ops.State; worker: Worker | null; dragging: boolean; over: boolean
  act: (s: ops.State) => void; pick: (id: number) => void; startDrag: (id: number) => void
  endDrag: () => void; hover: (on: boolean) => void; drop: () => void
}

function Column(props: ColumnProps) {
  const { place, state, worker, dragging, over, act, hover, drop } = props
  const { open } = useApp()
  const s = place === 'camp' ? null : ops.site(state, place)
  const from = worker && ops.whereIs(state, worker)
  const canDrop = dragging && !!s && from !== place
  const plan = over && dragging && worker && s ? ops.tryMove(state, worker.id, s.id) : null
  const onDrag = (e: DragEvent) => { if (canDrop) { e.preventDefault(); hover(true) } }

  return (
    <section
      id={`at-${place}`} aria-label={s?.name ?? 'Labour camp'}
      className={`column ${s ? '' : 'camp'} ${canDrop ? 'open' : ''} ${over ? 'over' : ''}`}
      onDragEnter={onDrag} onDragOver={onDrag}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) hover(false) }}
      onDrop={(e) => { e.preventDefault(); if (canDrop) drop() }}
    >
      <h2 className="board">
        <button onClick={() => open({ kind: 'place', place })}>{s ? <>{s.marathi && <span lang="mr">{s.marathi}</span>}{s.name}</> : <>{say('Labour camp', 'कामगार कॅम्प', 'मज़दूर कैंप')}</>}</button>
      </h2>
      <div className="job">
        <strong>{s ? ops.workToday(state, s.id) : say("No site today", 'आज साईट नाही', 'आज साइट नहीं')}</strong>
        <span>{s ? s.project : say("Waiting to be sent", 'पाठवण्यासाठी तयार', 'भेजने के लिए तैयार')}</span>
      </div>
      <div className="alerts">
        {plan && <Landing plan={plan} from={ops.placeName(state, from!)} trade={worker!.trade} />}
        {s && <Alerts site={s.id} state={state} act={act} />}
      </div>
      {TRADES.map((t) => <Crew key={t} {...props} trade={t} />)}
      <Foot site={s?.id} state={state} />
    </section>
  )
}

/** Shown on a column while someone is held over it. */
function Landing({ plan, from, trade }: { plan: ReturnType<typeof ops.tryMove>; from: string; trade: Trade }) {
  const bad = plan.leavesShort > 0 || !plan.fills || plan.late
  return (
    <div className={`landing ${bad ? 'warn' : ''}`}>
      <strong>{plan.late ? 'Gets there too late' : plan.fills ? `Fills a ${TRADE_NAME[plan.as][0]} gap` : 'Not needed here'}</strong>
      {plan.leavesShort > 0 && <span>Leaves {from} short a {TRADE_NAME[trade][0]}</span>}
      <span>There {ops.clock(plan.move.arrives)}, costs {ops.rupees(plan.move.cost)}</span>
    </div>
  )
}

function Alerts({ site, state, act }: { site: SiteId; state: ops.State; act: (s: ops.State) => void }) {
  const { open, role } = useApp()
  const office = role !== 'supervisor'
  const stuck = (d: ops.SiteDecision) => office && d.kind === 'gap' && !ops.suggest(state, site, d.trade).length
  const wanted = ops.siteDecisions(state, site), gaps = wanted.flatMap((d) => (d.kind === 'gap' && stuck(d) ? [d] : []))
  // Gaps nobody is free to fill become one line that says what to do.
  const mine = wanted.filter((d) => !stuck(d))
  const stop = ops.stopped(state, site)
  return (
    <>
      {stop && <div className="unsent"><strong>{ops.headcount(state, site)} people free to send</strong><span>Paid for today. Stopped for {stop.days} {stop.days === 1 ? 'day' : 'days'}</span><button onClick={() => act(ops.withStop(state, site, stop.why, 0))}>Work has started again</button></div>}
      {!ops.hasReported(state, site) && <div className="unsent"><strong>{say('Attendance not sent', 'हजेरी आली नाही', 'हाज़िरी नहीं आई')}</strong><span>{say("Showing yesterday's crew", 'कालचे कामगार दाखवले आहेत', 'कल के मज़दूर दिखाए हैं')}</span><button onClick={() => open({ kind: 'attendance', site })}>{say('Mark attendance', 'हजेरी लावा', 'हाज़िरी लगाएं')}</button></div>}
      {gaps.length > 0 && <div className="alert"><strong>{say(`${gaps.reduce((n, d) => n + d.short, 0)} ${gaps.reduce((n, d) => n + d.short, 0) === 1 ? 'worker' : 'workers'} short`, `${gaps.reduce((n, d) => n + d.short, 0)} कामगार कमी`, `${gaps.reduce((n, d) => n + d.short, 0)} मज़दूर कम`)}</strong><span>{gaps.map((d) => people(d.short, d.trade)).join(', ')}</span><button onClick={() => open({ kind: 'hire', site })}>{say('Add workers', 'कामगार जोडा', 'मज़दूर जोड़ें')}</button></div>}
      {mine.slice(0, 2).map((d) => {
        if (d.kind === 'stock') {
          const from = ops.stockSource(state, site, d.item)
          return (
            <div className="alert" key={d.item}>
              <strong>{say(`${ITEM_NAME[d.item]} runs out before ${ops.workday(ops.stockAt(state, site, d.item)!.days)}`, `${dayWord(ops.workday(ops.stockAt(state, site, d.item)!.days))}च्या आधी ${itemWord(d.item)} संपेल`, `${dayWord(ops.workday(ops.stockAt(state, site, d.item)!.days))} से पहले ${itemWord(d.item)} ख़त्म होगा`)}</strong>
              {!office ? <span>{ops.qty(d.short, d.item)} short. The office can see this</span> : from ? <button onClick={() => open({ kind: 'preview', title: `Send ${ITEM_NAME[d.item].toLowerCase()} to ${ops.site(state, site).name}`, next: ops.withStock(state, from.id, site, d.item, d.short), cta: `Confirm, send ${ops.qty(d.short, d.item)}` })}>{say(`Send ${ops.qty(d.short, d.item)} from ${from.name}`, `${from.name} मधून ${amountOf(d.short, d.item)} पाठवा`, `${from.name} से ${amountOf(d.short, d.item)} भेजें`)}</button>
                : <span>No site can spare {ops.qty(d.short, d.item)}</span>}
            </div>
          )
        }
        const ids = ops.suggest(state, site, d.trade)
        return (
          <div className="alert" key={d.trade}>
            <strong>{people(d.short, d.trade)} {say('short', 'कमी', 'कम')}</strong>
            <span>{ops.stakes(state, site, d.trade).risk}</span>
            {!office ? <span>The office can see this</span> : ids.length ? <button onClick={() => open({ kind: 'preview', title: `Send ${ids.length} to ${ops.site(state, site).name}`, next: ops.withMoves(state, site, d.trade, ids), cta: `Confirm, send ${ops.listOf(ids.map((i) => ops.firstName(state, i)))}` })}>{say(`Send ${ops.listOf(ids.map((i) => ops.firstName(state, i)))}`, `${ids.map((i) => ops.firstName(state, i)).join(', ')} पाठवा`, `${ids.map((i) => ops.firstName(state, i)).join(', ')} भेजें`)}</button>
              : null}
          </div>
        )
      })}
      {mine.length > 2 && <button className="textbtn" onClick={() => open({ kind: 'place', place: site })}>{mine.length - 2} {say('more to fix', 'आणखी बाकी', 'और बाकी')}</button>}
    </>
  )
}

function Crew({ place, trade, state, worker, pick, startDrag, endDrag }: ColumnProps & { trade: Trade }) {
  const { role, open } = useApp()
  const office = role !== 'supervisor'
  const c = ops.cell(state, place, trade)
  if (!c.need && !c.crew.length) return <div className="crew" />
  const coming = c.crew.filter((p) => p.move)
  const spare = place === 'camp' ? 0 : c.spare
  return (
    <div className="crew">
      <div className="hats">
        {c.crew.map((p) => {
          const free = office && ops.canMove(state, p.worker)
          const cls = `${p.move ? 'coming' : ''} ${place !== 'camp' && !ops.hasReported(state, place) ? 'old' : ''} ${worker?.id === p.worker.id ? 'held' : ''}`
          return (
            <button
              key={p.worker.id} className={cls} draggable={free} aria-disabled={office && !free} aria-pressed={worker?.id === p.worker.id}
              data-name={p.worker.name} aria-label={`${p.worker.name}, ${TRADE_NAME[trade][0]}`}
              onClick={() => (office ? free && pick(p.worker.id) : open({ kind: 'person', id: p.worker.id }))}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', p.worker.name)
                e.dataTransfer.effectAllowed = 'move'
                const id = p.worker.id
                // Chrome cancels the drag if the page changes in the same tick.
                setTimeout(() => startDrag(id))
              }}
              onDragEnd={endDrag}
            ><Hat trade={p.as} /></button>
          )
        })}
        {Array.from({ length: c.short }, (_, i) => <span key={i} className="missing"><Hat trade={trade} empty /></span>)}
      </div>
      <p>
        {cap(tradeWord(trade, true))} <b className={c.short ? 'bad' : ''}>{c.short ? `${c.crew.length}/${c.need}` : c.crew.length}</b>
        {spare > 0 && <em>{spare} {say('spare', 'जादा', 'ज़्यादा')}</em>}
        {coming.length > 0 && <em>{coming.length} due {ops.clock(Math.max(...coming.map((p) => p.move!.arrives))).split(' ')[0]}</em>}
      </p>
    </div>
  )
}

function Foot({ site, state }: { site?: SiteId; state: ops.State }) {
  const { money: seesMoney } = useApp()
  if (!site) return <div className="foot"><p className="fact"><span>{say('Paid to wait', 'थांबण्याची मजुरी', 'रुकने की मज़दूरी')}</span><b>{ops.rupees(ops.wagesAt(state, 'camp'))}</b></p></div>
  const cement = ops.stockAt(state, site, 'cement')
  const { done, spentPct: money, today } = ops.project(state, site)
  return (
    <div className="foot">
      {seesMoney && <p className="fact"><span>{say('Wages today', 'आजची मजुरी', 'आज की मज़दूरी')}</span><b>{ops.rupees(ops.wagesAt(state, site))}</b></p>}
      {seesMoney && <p className="fact"><span>{say('All costs today', 'आजचा सर्व खर्च', 'आज का कुल खर्च')}</span><b>{ops.rupees(today)}</b></p>}
      {cement && <p className="fact"><span>{itemWord('cement')}</span><b className={cement.short ? 'bad' : ''}>{amountOf(cement.have, 'cement')}</b></p>}
      <Bars done={done} spent={money} />
    </div>
  )
}
