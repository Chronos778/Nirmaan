import { useState } from 'react'
import {
  EXPENSE_KINDS, ITEMS, ITEM_NAME, ITEM_UNIT, KIND_NAME, RULES, STOPS, STOP_REASONS, TODAY, toPayday, TRADES, TRADE_NAME,
  type Item, type PlaceId, type Rates, type Site, type SiteId, type Trade, type Worker,
} from './data'
import {
  dailySummaryText, downloadFile, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson,
} from './dataio'
import { ClipboardArt, ItemArt, Portrait } from './Art'
import { calendar } from './events'
import { addDays, daysBetween, longDate, monthYear, shortDate } from './dates'
import { Hat } from './Hat'
import { useT } from './i18n'
import { Icon } from './Icon'
import { CashAlert, CashSteps } from './Money'
import * as ops from './ops'
import { ofSite, ofWorker, usePhotos } from './photos'
import { Face, PhotoSheet, SitePicture } from './SitePhotos'
import { lastDate } from './settle'
import { Location, SpotPick, SpotSheet } from './SiteMap'
import { nearLine, nearestStation, readSpot } from './spot'
import { call, explain } from './cloud'
import { AccountSheet, TeamSheet } from './Team'
import { NoSites } from './Sites'
import { PointFacts, PointPicture, Slider } from './Timeline'
import { TodoSheet } from './Today'
import { Bars, cap, Confirm, hour, Pick, Plate, SitePick, Stepper, TradePick, useApp, useSites, type Sheet } from './shared'

export function SheetBody({ sheet }: { sheet: Sheet }) {
  const { state } = useApp()
  const sites = useSites()
  const about = sheet.kind === 'photos' ? sheet.of : sheet
  const place = 'site' in about ? about.site : 'place' in about ? about.place : undefined
  const worker = 'worker' in about ? about.worker : sheet.kind === 'person' ? sheet.id : undefined
  if ((place && place !== 'camp' && !ops.site(state, place)) || (worker !== undefined && !ops.person(state, worker))) {
    return <><h2>No longer here</h2><p className="soft">Someone took this off the list.</p></>
  }
  if (!sites.length && ['need', 'late', 'buy', 'stop', 'expense', 'who'].includes(sheet.kind)) return <NoSites />
  switch (sheet.kind) {
    case 'place': return <Place key={sheet.place} place={sheet.place} />
    case 'person': return <Person key={sheet.id} id={sheet.id} />
    case 'attendance': return <Attendance key={sheet.site} site={sheet.site} />
    case 'who': return <Who />
    case 'stock': return <StockSheet site={sheet.site} item={sheet.item} />
    case 'progress': return <Progress site={sheet.site} />
    case 'expense': return <Expense site={sheet.site} />
    case 'need': return <Need site={sheet.site} />
    case 'late': return <Late />
    case 'payment': return <Payment id={sheet.id} />
    case 'bill': return <Bill />
    case 'buy': return <Buy site={sheet.site} item={sheet.item} />
    case 'stop': return <Stop site={sheet.site} />
    case 'start': return <Start />
    case 'spot': return <SpotSheet key={sheet.site} site={sheet.site} />
    case 'hire': return <Hire />
    case 'todo': return <TodoSheet />
    case 'photos': return <PhotoSheet key={JSON.stringify(sheet.of)} of={sheet.of} />
    case 'date': return <AddDate date={sheet.date} />
    case 'report': return <Report />
    case 'data': return <DataSheet />
    case 'work': return <Work site={sheet.site} />
    case 'bank': return <BankSheet />
    case 'rates': return <RatesSheet />
    case 'team': return <TeamSheet />
    case 'account': return <AccountSheet />
    case 'summary': return <SummarySheet />
    case 'preview': return <Preview title={sheet.title} next={sheet.next} cta={sheet.cta} />
    case 'cash': return <><h2>Cash coming up</h2><CashAlert /><CashSteps /></>
  }
}

function Preview({ title, next, cta }: { title: string; next: ops.State; cta: string }) {
  return (
    <>
      <h2>{title}</h2>
      <p className="soft">Review what changes across all sites and cash before confirming.</p>
      <Confirm next={next}>{cta}</Confirm>
    </>
  )
}

// One site

function Place({ place }: { place: PlaceId }) {
  const { state, open, money } = useApp()
  const [picked, setPicked] = useState<number | null>(null)
  if (place === 'camp') return <Camp />
  const points = ops.timeline(state, place), now = points.findIndex((x) => x.when === 'now')
  const at = Math.min(picked ?? now, points.length - 1)
  const slider = points.length > 1 && <Slider points={points} at={at} set={(i) => setPicked(i === now ? null : i)} />
  if (at !== now) {
    return (
      <>
        <div className="banner"><PointPicture site={place} point={points[at]} /></div>
        <h2 className="where"><Plate site={place} /></h2>
        {slider}
        <PointFacts site={place} point={points[at]} />
      </>
    )
  }
  const s = ops.site(state, place)
  const p = ops.project(state, place)
  const need = TRADES.reduce((n, t) => n + ops.cell(state, place, t).need, 0)
  const here = ops.headcount(state, place)
  const heavy = p.spentPct - p.done > 5
  return (
    <>
      <div className="banner"><SitePicture site={place} /><PhotoButton site={place} /></div>
      <h2 className="where"><Plate site={place} /></h2>
      {slider}
      <div className="work editable"><p><strong>{ops.workToday(state, place)}</strong>{s.project}</p>{!ops.stopped(state, place) && <button className="textbtn" onClick={() => open({ kind: 'work', site: place })}>Change</button>}</div>
      <dl className="trio">
        <div><dt>{ops.hasReported(state, place) ? 'In today' : 'Expected'}</dt><dd className={here < need ? 'bad' : ''}>{here}{need > 0 && <small> of {need}</small>}</dd></div>
        <div><dt>Built</dt><dd>{p.done}%</dd></div>
        {money ? <div><dt>Spent</dt><dd className={heavy ? 'bad' : ''}>{p.spentPct}%</dd></div> : <div><dt>Planned</dt><dd>{s.planned}%</dd></div>}
      </dl>
      <Stopped site={place} />
      <Fixes site={place} />
      <div className="quick">
        <button onClick={() => open({ kind: 'attendance', site: place })}><i><Icon name="roll" /></i>Attendance</button>
        <button onClick={() => open({ kind: 'progress', site: place })}><i><Icon name="rise" /></i>Progress</button>
        <button onClick={() => open({ kind: 'expense', site: place })}><i><Icon name="rupee" /></i>Expense</button>
        <button onClick={() => open({ kind: 'date' })}><i><Icon name="calendar" /></i>Add date</button>
        <button onClick={() => open({ kind: 'stop', site: place })}><i><Icon name="pause" /></i>Stop work</button>
      </div>
      <Location site={place} />
      <section className="part">
        <h3>Crew</h3>
        <ul className="crewlist">{TRADES.map((t) => <CrewRow key={t} place={place} trade={t} />)}</ul>
      </section>
      <section className="part">
        <h3>Material</h3>
        <ul className="list stocklines">
          {ITEMS.map((i) => {
            const k = ops.stockAt(state, place, i)
            return k && (
              <li key={i}><button onClick={() => open({ kind: 'stock', site: place, item: i })}>
                <span className="mini stock"><ItemArt item={i} /></span>
                <span className="main"><b>{ITEM_NAME[i]}</b><span className={k.short ? 'bad' : ''}>{k.short ? `Runs out before ${k.truck}` : `Lasts until ${cap(k.truck)}`}</span></span>
                <span className="end">{ops.qty(k.have, i)}</span>
              </button></li>
            )
          })}
        </ul>
      </section>
      <section className="part">
        <h3>Finish</h3>
        <Handover site={place} />
        {money && <p className="line"><span>Wages today</span><b>{ops.rupees(ops.wagesAt(state, place))}</b></p>}
        {money && <p className="line"><span>All costs added today</span><b>{ops.rupees(p.today)}</b></p>}
      </section>
    </>
  )
}

/** Shown while a site is stopped, with the one button that ends it. */
function Stopped({ site }: { site: SiteId }) {
  const { state, act } = useApp()
  const stop = ops.stopped(state, site)
  if (!stop) return null
  return (
    <div className="fix unsure">
      <strong>Stopped for {stop.days} {stop.days === 1 ? 'day' : 'days'}, {stop.why.toLowerCase()}</strong>
      <p>{ops.headcount(state, site)} people are paid for today and free to send to other sites.</p>
      <button className="btn" onClick={() => act(ops.withStop(state, site, stop.why, 0))}>Work has started again</button>
    </div>
  )
}

function FaceButton({ worker }: { worker: Worker }) {
  const { open } = useApp()
  const has = usePhotos(ofWorker(worker)).length > 0
  return (
    <button className="facebtn" aria-label={has ? `Change ${worker.name}'s photo` : `Add a photo of ${worker.name}`} onClick={() => open({ kind: 'photos', of: { worker: worker.id } })}>
      <Face worker={worker} trade={worker.trade} /><i><Icon name="camera" /></i>
    </button>
  )
}

function PhotoButton({ site }: { site: SiteId }) {
  const { open } = useApp()
  const n = usePhotos(ofSite(site)).length
  return <button className="photobtn" onClick={() => open({ kind: 'photos', of: { site } })}><Icon name="camera" />{n ? `${n} ${n === 1 ? 'photo' : 'photos'}` : 'Add photo'}</button>
}

function Camp() {
  const { state } = useApp()
  const n = ops.headcount(state, 'camp')
  return (
    <>
      <h2 className="where"><Plate site="camp" /></h2>
      <p className="work"><strong>{n ? `${n} free to send` : 'Everyone is placed'}</strong>Waiting at Palghar</p>
      <ul className="crewlist">{TRADES.map((t) => <CrewRow key={t} place="camp" trade={t} start />)}</ul>
      <p className="line first"><span>Paid to wait today</span><b>{ops.rupees(ops.wagesAt(state, 'camp'))}</b></p>
    </>
  )
}

/** One trade on one line. Tap to see the people. */
function CrewRow({ place, trade, start = false }: { place: PlaceId; trade: Trade; start?: boolean }) {
  const { state, open } = useApp()
  const [shown, setShown] = useState(start)
  const c = ops.cell(state, place, trade)
  if (!c.need && !c.crew.length) return null
  const coming = c.crew.filter((p) => p.move)
  const sure = place === 'camp' || ops.hasReported(state, place)
  return (
    <li>
      <button className="crewhead" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <Portrait trade={trade} />
        <span className="main">
          <b>{cap(TRADE_NAME[trade][1])}</b>
          {c.short > 0 ? <span className="bad">{c.short} short</span> : place !== 'camp' && c.spare > 0 ? <span className="way">{c.spare} spare</span> : null}
          {coming.length > 0 && <span className="way">{coming.length} due {hour(Math.max(...coming.map((p) => p.move!.arrives)))}</span>}
        </span>
        <span className="end">{c.crew.length}{c.short > 0 && <small> of {c.need}</small>}</span>
        <Icon name="next" />
      </button>
      {shown && (
        <div className="big-hats">
          {c.crew.map((p) => (
            <button key={p.worker.id} onClick={() => open({ kind: 'person', id: p.worker.id })} aria-label={p.worker.name} className={`${p.move ? 'coming' : ''} ${sure ? '' : 'old'}`}>
              <Face worker={p.worker} trade={p.as} /><span>{p.worker.name.split(' ')[0]}</span>
            </button>
          ))}
          {Array.from({ length: c.short }, (_, i) => <div key={i}><Hat trade={trade} empty /><span className="bad">Missing</span></div>)}
        </div>
      )}
    </li>
  )
}

/** Everything wrong at a site as short rows, with one button that fixes all of it. */
function Fixes({ site }: { site: SiteId }) {
  const { state, open, role } = useApp()
  const office = role !== 'supervisor'
  const list = ops.siteDecisions(state, site)
  const reported = ops.hasReported(state, site)
  if (!list.length && reported) return null
  const all = ops.fixAll(state, site)
  const lost = Math.max(0, ...list.map((d) => (d.kind === 'gap' ? d.cost : 0)))
  const risk = list.find((d) => d.kind === 'gap' && d.cost === lost && lost > 0)
  return (
    <section className="fixes">
      <h3>{list.length + (reported ? 0 : 1)} to fix</h3>
      {risk?.kind === 'gap' && <p className="risk">{ops.stakes(state, site, risk.trade).risk}</p>}
      <ul>
        {!reported && (
          <li><div className="fixrow">
            <span className="mini roll"><ClipboardArt /></span>
            <span className="main"><b>Attendance not sent</b><span>Nobody can be moved until it's marked</span></span>
            <button className="btn small" onClick={() => open({ kind: 'attendance', site })}>Mark</button>
          </div></li>
        )}
        {list.map((d) => (d.kind === 'gap' ? <GapRow key={d.trade} site={site} trade={d.trade} short={d.short} /> : <StockRow key={d.item} site={site} item={d.item} />))}
      </ul>
      {!office && list.length > 0 && <p className="soft">The office sees this too, and decides who and what to send.</p>}
      {office && all && list.length > 1 && all.steps > 1 && (
        <button className="btn go" onClick={() => open({ kind: 'preview', title: `Fix ${ops.site(state, site).name}`, next: all.after, cta: `Confirm, ${ops.rupees(all.cost)}` })}>
          {all.left ? `Send ${all.what}` : 'Fix all'}
          <span>{all.left ? `${ops.rupees(all.cost)}. ${all.left} ${all.left === 1 ? 'gap stays' : 'gaps stay'} open` : `${cap(all.what)}, ${ops.rupees(all.cost)}`}</span>
        </button>
      )}
    </section>
  )
}

function StockRow({ site, item }: { site: SiteId; item: Item }) {
  const { state, open, role } = useApp()
  const office = role !== 'supervisor'
  const k = ops.stockAt(state, site, item)!
  const from = ops.stockSource(state, site, item)
  return (
    <li><div className="fixrow">
      <span className="mini stock"><ItemArt item={item} /></span>
      <span className="main"><b>{ITEM_NAME[item]} <em>{ops.qty(k.short, item)} short</em></b><span>{!office ? `Runs out before ${cap(k.truck)}` : from ? `${from.name} can spare it, ${ops.rupees(RULES.tempoTrip)}` : 'No site can spare it. Ask for an early truck'}</span></span>
      {office && from && <button className="btn small" onClick={() => open({ kind: 'preview', title: `Send ${ITEM_NAME[item].toLowerCase()} to ${ops.site(state, site).name}`, next: ops.withStock(state, from.id, site, item, k.short), cta: `Confirm, send ${ops.qty(k.short, item)}` })}>Send</button>}
    </div></li>
  )
}

function GapRow({ site, trade, short }: { site: SiteId; trade: Trade; short: number }) {
  const { state, open, role } = useApp()
  const [others, setOthers] = useState(false)
  if (role === 'supervisor') {
    return (
      <li><div className="fixrow"><span className="fixinfo"><Portrait trade={trade} />
        <span className="main"><b>{cap(TRADE_NAME[trade][short === 1 ? 0 : 1])} <em>{short} short</em></b><span>{ops.stakes(state, site, trade).risk}</span></span>
      </span></div></li>
    )
  }
  const ids = ops.suggest(state, site, trade)
  const plan = ops.withMoves(state, site, trade, ids)
  const people = ops.candidates(state, site, trade, [])
  const best = ids.map((id) => people.find((c) => c.worker.id === id)!)
  const last = plan.at(-1)
  return (
    <li>
      <div className="fixrow">
        <button className="fixinfo" aria-expanded={others} disabled={!people.length} onClick={() => setOthers(!others)}>
        <Portrait trade={trade} />
        <span className="main">
          <b>{cap(TRADE_NAME[trade][short === 1 ? 0 : 1])} <em>{short} short</em></b>
          <span>{ids.length ? `${ops.listOf(ids.map((i) => ops.firstName(state, i)))} by ${hour(Math.max(...last!.moves.map((m) => m.arrives)))}, ${ops.rupees(ops.actionCost(last!))}` : 'Nobody is spare'}{people.length > 0 && <u>{others ? 'Hide' : ids.length ? 'Others' : 'See who'}</u>}</span>
        </span>
        </button>
        {ids.length > 0 && <button className="btn small" onClick={() => open({ kind: 'preview', title: `Send ${ids.length} to ${ops.site(state, site).name}`, next: plan, cta: `Confirm, send ${ids.length}` })}>Send {ids.length}</button>}
      </div>
      {others && (
        <div className="otherlist">
          <p className="why">
            {best.map((c) => `${c.worker.name.split(' ')[0]} is ${c.from === 'camp' ? 'free at the camp' : `spare at ${ops.placeName(state, c.from)}`}${c.secondSkill ? ` and also works as a ${TRADE_NAME[trade][0]}` : ''}.`).join(' ')}
            {best.length > 0 && ' We prioritise availability, then trade and travel time.'}
          </p>
          <div className="chooseworker"><strong>Tap to send</strong><span>{people.some((c) => c.worker.samplePast) ? 'Sample attendance' : 'Past attendance'}</span></div>
          <ul className="list">
            {people.slice(0, 8).map((c) => (
              <li key={c.worker.id}>
                <button onClick={() => open({ kind: 'preview', title: `Send ${c.worker.name} to ${ops.site(state, site).name}`, next: ops.withMoves(state, site, trade, [c.worker.id]), cta: `Confirm, send ${c.worker.name.split(' ')[0]}` })}>
                  <Face worker={c.worker} trade={c.worker.trade} />
                  <span className="main"><b>{c.worker.name}</b><span className={c.leavesShort ? 'bad' : ''}>{c.leavesShort ? `Leaves ${ops.placeName(state, c.from)} short` : `Free at ${c.from === 'camp' ? 'the camp' : ops.placeName(state, c.from)}`}</span><Came worker={c.worker} kind={ops.site(state, site).kind} /></span>
                  <span className="end">{hour(c.move.arrives)}<em>{ops.rupees(c.move.cost)}</em></span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  )
}

function StockFix({ site, item }: { site: SiteId; item: Item }) {
  const { state, open, role } = useApp()
  const k = ops.stockAt(state, site, item)!
  const from = ops.stockSource(state, site, item)
  return (
    <div className="fix">
      <strong>{ITEM_NAME[item]} runs out before {cap(k.truck)}</strong>
      <p>{ops.qty(k.have, item)} left, {ops.qty(k.short, item)} short.</p>
      {role === 'supervisor' ? <p>The office sees this too. If the truck comes early, record it below.</p> : from ? (
        <button className="btn go" onClick={() => open({ kind: 'preview', title: `Transfer ${ITEM_NAME[item].toLowerCase()}`, next: ops.withStock(state, from.id, site, item, k.short), cta: `Confirm, send ${ops.qty(k.short, item)}` })}>
          Send {ops.qty(k.short, item)} from {from.name}<span>One tempo trip, {ops.rupees(RULES.tempoTrip)}. {from.name} still lasts until its own truck.</span>
        </button>
      ) : <p>No site can spare this much. Ask the supplier to come early.</p>}
    </div>
  )
}

// One person

function Person({ id }: { id: number }) {
  const { state, act, open, role, money } = useApp()
  const [sure, setSure] = useState(false)
  const w = ops.person(state, id)
  const move = ops.moveFor(state, id)
  const statusNow = ops.statusOf(state, w)
  const otNow = ops.otOf(state, w)
  const here = statusNow !== 'absent'
  const at = ops.whereIs(state, w)
  const free = ops.canMove(state, w) && role !== 'supervisor'
  const [status, setStatus] = useState<ops.AttendanceStatus>(statusNow)
  const [ot, setOt] = useState(otNow)
  const detailChanged = status !== statusNow || ot !== otNow
  const choices = ops.sites(state).filter((s) => s.id !== at).map((s) => ({ s, p: ops.tryMove(state, id, s.id) }))
    .map((c) => ({ ...c, good: c.p.fills && !c.p.late && !c.p.leavesShort }))
    .sort((a, b) => Number(b.good) - Number(a.good) || Number(b.p.fills) - Number(a.p.fills) || a.p.move.arrives - b.p.move.arrives)
  return (
    <>
      <div className="face">
        <FaceButton worker={w} />
        <h2>{w.name}</h2>
        <p>{cap(TRADE_NAME[w.trade][0])}{w.also && ` and ${TRADE_NAME[w.also][0]}`} · {at === 'camp' ? 'Labour camp' : ops.site(state, at).name}</p>
      </div>
      <dl className="trio">
        {money && <div><dt>Day rate</dt><dd>{ops.rupees(ops.ratesOf(state)[w.trade])}</dd></div>}
        <div><dt>Days this week</dt><dd>{ops.daysWorked(state, w)}</dd></div>
        {money ? <div><dt>{toPayday() ? 'Due so far' : 'Due today'}</dt><dd>{ops.rupees(ops.weekPay(state, w))}</dd></div> : <div><dt>Today</dt><dd>{statusNow === 'full' ? 'In' : statusNow === 'half' ? 'Half' : 'Absent'}</dd></div>}
      </dl>
      <PastWork worker={w} />
      {move && <p className="note">Sent to {ops.site(state, move.to).name}, there by {ops.clock(move.arrives)}.</p>}
      {!here && <p className="note bad">Absent today.</p>}
      {statusNow === 'half' && <p className="note">Marked half day today{money && ` (${ops.rupees(ops.ratesOf(state)[w.trade] * 0.5)})`}.</p>}
      {otNow > 0 && <p className="note">Overtime today: +{otNow}h{money && ` (${ops.rupees(ops.otPay(state, w.trade, otNow))})`}.</p>}
      {here && !move && !ops.canMove(state, w) && <p className="note">{ops.placeName(state, at)} hasn't sent attendance, so {ops.firstName(state, id)} can't be moved yet.</p>}
      {free && (
        <>
          <h3 className="ask">{move ? 'Send on to' : 'Send to'}</h3>
          <ul className="list choices">
            {choices.map(({ s, p, good }) => (
              <li key={s.id}>
                <button className={good ? 'good' : ''} onClick={() => open({ kind: 'preview', title: `Send ${w.name} to ${s.name}`, next: p.after, cta: `Confirm, send to ${s.name}` })}>
                  <span className="main"><b>{s.name}</b><span className={good ? 'ok' : ''}>{p.late ? 'Gets there too late' : p.leavesShort ? `${p.fills ? 'Needed, but leaves' : 'Not needed, and leaves'} ${ops.placeName(state, at)} short` : p.fills ? 'Needed there' : ops.stopped(state, s.id) ? 'Stopped today' : 'Not needed there'}</span></span>
                  <span className="end">{hour(p.move.arrives)}<em>{ops.rupees(p.move.cost)}</em></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <section className="part">
        <h3>Today's attendance & overtime</h3>
        <Pick label="Shift" value={status} set={(s) => { setStatus(s); if (s === 'absent') setOt(0) }} options={[['full', 'Full day'], ['half', 'Half day'], ['absent', 'Absent']]} />
        {status !== 'absent' && <Stepper label="Overtime hours (1.5×)" value={ot} set={setOt} min={0} max={8} unit="h" />}
        {detailChanged && <button className="btn go" onClick={() => act(ops.withMarkDetail(state, id, status, ot))}>Save attendance{ot > 0 && money ? ` (+${ops.rupees(ops.otPay(state, w.trade, ot))})` : ''}</button>}
      </section>
      {role !== 'supervisor' && (ops.isLeaving(state, w)
        ? <p className="note">{ops.firstName(state, id)} is leaving. They come off the list once Saturday's wages are paid.</p>
        : <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => (sure ? act(ops.withLeft(state, id)) : setSure(true))}>{sure ? `Tap again: today is ${ops.firstName(state, id)}'s last day` : 'Has left the company'}</button>)}
    </>
  )
}

// Attendance

/** How often they came before, and how many jobs like this one they've done. */
function Came({ worker, kind }: { worker: Worker; kind: Site['kind'] }) {
  const r = ops.record(worker), like = worker.past?.filter((p) => p.kind === kind).length
  if (!r) return <span className="came">No attendance history</span>
  return <span className="came"><b>{r.pct}%</b> attendance{like ? ` · ${like} similar ${like === 1 ? 'job' : 'jobs'}` : ''}</span>
}

/** Attendance on finished projects: the total first, each project when opened. */
function PastWork({ worker }: { worker: Worker }) {
  const r = ops.record(worker), past = worker.past ?? []
  if (!r) return <p className="note soft">No attendance recorded on previous projects.</p>
  return (
    <details className="pastwork">
      <summary>
        <svg className="ring" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" /><circle cx="24" cy="24" r="21" pathLength="100" strokeDasharray={`${r.pct} 100`} /><text x="24" y="29">{r.pct}%</text></svg>
        <span className="main"><b>Attendance{worker.samplePast && <small>Sample</small>}</b><span className="sr-only">{r.pct}%. </span>{r.came} of {r.days} days · <span className="jobcount">{past.length} {past.length === 1 ? 'project' : 'projects'}</span></span>
        <Icon name="next" />
      </summary>
      <ul>
        {past.map((p) => (
          <li key={p.name + p.from}>
            <img src={`/sites/${p.kind}.jpg`} alt="" />
            <span className="main"><b>{p.name}</b>{monthYear(p.from)} – {monthYear(p.to)}</span>
            <span className="end"><b>{Math.round((p.came / p.days) * 100)}%</b>{p.came} of {p.days}</span>
          </li>
        ))}
      </ul>
      <p>Only working days on completed projects count.</p>
    </details>
  )
}

function Who() {
  const { state, open } = useApp()
  const sites = useSites()
  return (
    <>
      <h2>Take attendance</h2>
      <ul className="list menu">
        {sites.map((s) => (
          <li key={s.id}><button onClick={() => open({ kind: 'attendance', site: s.id })}>
            <span className="main"><b>{s.name}</b>
              <span className={ops.hasReported(state, s.id) ? '' : 'bad'}>
                {sent(state, s)}
              </span>
            </span>
            <Icon name="next" />
          </button></li>
        ))}
      </ul>
    </>
  )
}

/** Who marked a site today: the latest change here, or whoever sent it this morning. */
function sent(state: ops.Entry[], s: Site) {
  const last = state.findLast((a) => a.reported === s.id)
  if (last) return `Marked by ${last.by}, ${time(last.at)}`
  return !s.attendance ? 'Not sent yet' : s.attendance.by ? `Sent by ${s.attendance.by}, ${s.attendance.at}` : 'New site today'
}
const time = (at: number) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })

function Attendance({ site }: { site: SiteId }) {
  const { state } = useApp()
  const crew = ops.everyone(state).filter((w) => ops.whereIs(state, w) === site)
  const [marks, setMarks] = useState<Record<number, boolean>>(() => Object.fromEntries(crew.map((w) => [w.id, ops.isIn(state, w)])))
  const here = crew.filter((w) => marks[w.id]).length
  return (
    <>
      <h2>{ops.site(state, site).name} attendance</h2>
      <p className="soft">Tap anyone who is not here.</p>
      {TRADES.map((t) => {
        const list = crew.filter((w) => w.trade === t)
        return list.length > 0 && (
          <section className="row" key={t}>
            <h3>{cap(TRADE_NAME[t][1])} <b>{list.filter((w) => marks[w.id]).length} of {list.length}</b></h3>
            <div className="big-hats">
              {list.map((w) => (
                <button key={w.id} aria-pressed={marks[w.id]} aria-label={`${w.name}, ${marks[w.id] ? 'in' : 'absent'}`} className={marks[w.id] ? '' : 'out'} onClick={() => setMarks((m) => ({ ...m, [w.id]: !m[w.id] }))}>
                  <Face worker={w} trade={t} empty={!marks[w.id]} /><span>{w.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </section>
        )
      })}
      <Confirm next={ops.withAttendance(state, site, marks)}>Send attendance, {here} of {crew.length} in</Confirm>
    </>
  )
}

// Changes

function Report() {
  const { state, open, undo, clear, role, roleSite, me, money } = useApp()
  const t = useT()
  const [sure, setSure] = useState(false)
  const [pendingUndo, setPendingUndo] = useState<string | null>(null)
  const isOwner = role === 'owner'
  const isSup = role === 'supervisor'
  const rows: [Sheet, string, string][] = [
    [isSup && me.sites.length === 1 ? { kind: 'attendance', site: roleSite } : { kind: 'who' }, "Workers didn't come", 'Mark attendance for a site'],
    [{ kind: 'need', site: isSup ? roleSite : undefined }, 'A site needs more people', 'Or fewer than planned'],
    [{ kind: 'stop', site: isSup ? roleSite : undefined }, 'Work stopped at a site', 'Rain, an accident, no power or an inspection'],
    ...(!isSup ? [[{ kind: 'hire' }, 'New worker joined', 'Add them to a site or the camp'] as [Sheet, string, string]] : []),
    ...(!isSup ? [[{ kind: 'start' }, 'A new site started', 'With its people, material and budget'] as [Sheet, string, string]] : []),
    [{ kind: 'late' }, 'A delivery date changed', 'Later or earlier than planned'],
    [{ kind: 'buy', site: isSup ? roleSite : undefined }, 'Material arrived', 'Bought today or sent by a supplier'],
    [{ kind: 'expense', site: isSup ? roleSite : undefined }, 'Money was spent', 'Transport, repair, tools and more'],
    ...(!isSup ? [[{ kind: 'bill' }, 'A new bill or payment', 'To pay later, or coming from a client'] as [Sheet, string, string]] : []),
    ...(!isSup ? [[{ kind: 'payment' }, 'A payment date changed', 'Or mark a bill paid / received'] as [Sheet, string, string]] : []),
    [{ kind: 'date' }, 'Add an important date', 'Inspection, visit, meeting or deadline'],
    [{ kind: 'summary' }, 'Daily summary', 'Copy or share on WhatsApp'],
    ...(!isSup ? [[{ kind: 'data' }, 'Reports and data', 'Attendance, wages and backups to download'] as [Sheet, string, string]] : []),
  ]
  // A supervisor sees their own changes here. The office sees everyone's.
  const log = isSup ? state.filter((a) => a.own) : state
  return (
    <>
      <h2>{t('WhatChanged')}</h2>
      <ul className="reportgrid">
        {rows.map(([to, title, sub]) => (
          <li key={title}>
            <button onClick={() => open(to)}>
              <b>{title}</b>
              <span>{sub}</span>
            </button>
          </li>
        ))}
      </ul>
      {log.length > 0 && (
        <section className="log">
          <h3>{isSup ? 'You changed today' : t('ChangedToday')}</h3>
          <ol>
            {[...log].reverse().map((a) => {
              const deps = ops.dependents(state, a.id)
              const confirming = pendingUndo === a.id
              return (
                <li key={a.id} className="logitem">
                  <div className="logrow">
                    <span>{a.label}<small>{a.by}, {time(a.at)}</small>{a.lost && <small className="bad">{a.lost}</small>}</span>
                    {money && ops.actionCost(a) > 0 && <b>{ops.rupees(ops.actionCost(a))}</b>}
                    <button className="undobtn" onClick={() => {
                      if (deps.length && !confirming) { setPendingUndo(a.id); return }
                      undo(a.id); setPendingUndo(null)
                    }}>{confirming ? 'Undo anyway' : 'Undo'}</button>
                  </div>
                  {confirming && deps.length > 0 && <p className="bad logwarn">{deps.length} later {deps.length === 1 ? 'change depends' : 'changes depend'} on this and will be marked uncounted. <button className="textbtn" onClick={() => setPendingUndo(null)}>Keep</button></p>}
                </li>
              )
            })}
          </ol>
          {isOwner && (
            <div className="resetbox">
              {!sure ? <button className="btn quiet" onClick={() => setSure(true)}>{t('StartDayAgain')}</button> : (
                <div className="pinbox">
                  <p>This takes back all {state.length} of today's changes, for everyone.</p>
                  <div className="pair">
                    <button className="btn quiet" onClick={() => setSure(false)}>Keep them</button>
                    <button className="btn danger" onClick={clear}>Take them back</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}

function SummarySheet() {
  const { state, role, me, close } = useApp()
  const t = useT()
  const [copied, setCopied] = useState(false)
  const text = dailySummaryText(state, role === 'supervisor' ? me.sites : undefined)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const share = async () => {
    try { await navigator.share({ title: 'Nirmaan Daily Summary', text }) } catch { /* cancelled */ }
  }

  return (
    <>
      <h2 className="phototitle">{t('DailySummary')}</h2>
      <div className="photosheet">
        <p className="photosub">Ready to paste into WhatsApp or email</p>
        <pre className="summarybox">{text}</pre>
        <div className={canShare ? 'pair' : ''}>
          <button className="btn go" onClick={() => void copy()}>{copied ? t('Copied') : t('CopyWhatsApp')}</button>
          {canShare && <button className="btn quiet photosecondary" onClick={() => void share()}>{t('Share')}</button>}
        </div>
        <button className="textbtn lone" onClick={close}>{t('Done')}</button>
      </div>
    </>
  )
}

function DataSheet() {
  const { state, role } = useApp()
  const [read, setRead] = useState<ReturnType<typeof validateScenarioJson> | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => { setProblem(null); setFileName(file?.name ?? null); setRead(file ? validateScenarioJson(await file.text()) : null) }
  const replace = async () => {
    if (!read?.ok) return
    setBusy(true)
    try {
      // The records belong to the open day, whatever day the file was written on.
      const { today: _, now: __, ...records } = read.dataset
      await call('replace_records', { p_records: records })
      location.reload()
    } catch (e) { setProblem(explain(e)); setBusy(false) }
  }

  return (
    <>
      <h2>Reports and data</h2>
      <section className="part">
        <h3>Download</h3>
        <div className="exportgrid">
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-attendance-${TODAY}.csv`, exportAttendanceCsv(state))}>Attendance</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-payroll-${TODAY}.csv`, exportPayrollCsv(state))}>Wages</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-changes-${TODAY}.csv`, exportLogCsv(state))}>Today's changes</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-backup-${TODAY}.json`, exportScenarioJson(state), 'application/json')}>Full backup</button>
        </div>
      </section>
      {role === 'owner' && (
        <section className="part">
          <h3>Load records from a file</h3>
          <p className="soft">Replaces every site, worker and payment with what is in the file.</p>
          <label className="uploadzone">
            <Icon name="plus" />
            <span><b>{fileName ?? 'Choose a records file'}</b><small>{fileName ? 'Tap to choose another' : 'A backup or a JSON file'}</small></span>
            <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.currentTarget.files?.[0])} />
          </label>
          {read && !read.ok && <ul className="errlist">{read.errors.map((e) => <li key={e} className="bad">{e}</li>)}</ul>}
          {read?.ok && (
            <div className="pinbox">
              <p>The file has {read.summary}. Loading it replaces the records everyone sees now, and clears today's changes. Download a full backup first.</p>
              <button className="btn danger" disabled={busy} onClick={() => void replace()}>{busy ? 'Loading…' : 'Replace the records'}</button>
            </div>
          )}
          {problem && <p className="bad" role="alert">{problem}</p>}
          <button className="textbtn lone" onClick={() => downloadFile('nirmaan-example.json', templateScenarioJson(), 'application/json')}>Download an example file</button>
        </section>
      )}
    </>
  )
}

/** What a site is working on today, as shown on every screen. */
function Work({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(state, site)
  const [text, setText] = useState(s.today)
  const what = text.trim()
  return (
    <>
      <h2>Work at {s.name}</h2>
      <label className="field"><span>What is being done today?</span><input id="work-text" value={text} maxLength={60} placeholder="Slab pour at 2 pm" onChange={(e) => setText(e.target.value)} autoComplete="off" /></label>
      <Confirm quiet next={what.length > 1 && what !== s.today ? ops.withWork(state, site, what) : null}>{what.length < 2 ? 'Say what it is first' : what === s.today ? 'No change yet' : 'Save'}</Confirm>
    </>
  )
}

/** Puts the bank balance right when it doesn't match the real one. */
function BankSheet() {
  const { state } = useApp()
  const was = ops.bankOf(state)
  const [amount, setAmount] = useState(Math.max(0, Math.round(was)))
  return (
    <>
      <h2>In the bank this morning</h2>
      <p className="soft">Enter what the bank showed before anything was paid today.</p>
      <Digits big id="bank-amount" label="Balance in rupees" value={amount} set={setAmount} most={11} />
      <Confirm next={amount !== Math.round(was) ? ops.withBank(state, amount) : null}>{amount !== Math.round(was) ? `Save ${ops.rupees(amount)}` : 'No change yet'}</Confirm>
    </>
  )
}

/** What each trade is paid. Everything about wages follows from these six numbers. */
function RatesSheet() {
  const { state } = useApp()
  const was = ops.ratesOf(state)
  const [rates, setRates] = useState<Rates>(was)
  const missing = TRADES.find((t) => !rates[t]), same = TRADES.every((t) => rates[t] === was[t])
  return (
    <>
      <h2>Day rates</h2>
      <p className="soft">Rupees for a full day. New rates count for the whole of this week's wages, paid on Saturday. A site's spending on earlier days stays as it was.</p>
      <ul className="rates">
        {TRADES.map((t) => <li key={t}><span className="who"><Portrait trade={t} /></span><Digits id={`rate-${t}`} label={cap(TRADE_NAME[t][0])} value={rates[t]} set={(n) => setRates({ ...rates, [t]: n })} most={5} /></li>)}
      </ul>
      <Confirm next={!missing && !same ? ops.withRates(state, rates) : null}>{missing ? `Enter a rate for ${TRADE_NAME[missing][1]}` : same ? 'No change yet' : 'Save day rates'}</Confirm>
    </>
  )
}

function Need({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const sites = useSites()
  const [site, setSite] = useState<SiteId>(first ?? sites[0].id)
  const [trade, setTrade] = useState<Trade>('helper')
  const [more, setMore] = useState(2)
  const need = ops.cell(state, site, trade).need
  const change = Math.max(more, -need)
  const next = change ? ops.withNeed(state, site, trade, change) : null
  return (
    <>
      <h2>People needed today</h2>
      <SitePick value={site} set={setSite} />
      <TradePick value={trade} set={setTrade} />
      <Stepper label={`${cap(TRADE_NAME[trade][1])} needed`} value={need + change} set={(n) => setMore(n - need)} min={0} max={60} />
      <p className="soft">Planned: {need}. There now: {ops.cell(state, site, trade).crew.length}.</p>
      {ops.stopped(state, site)
        ? <p className="note bad">{ops.site(state, site).name} is stopped today, so it needs nobody until work starts again.</p>
        : <Confirm next={next}>{next ? `Save, ${ops.site(state, site).name} needs ${need + change}` : 'No change yet'}</Confirm>}
    </>
  )
}

function Hire() {
  const { state, open } = useApp()
  const [name, setName] = useState('')
  const [trade, setTrade] = useState<Trade>('helper')
  const [place, setPlace] = useState<PlaceId>('camp')
  const ok = name.trim().length > 1, rate = ops.rupees(ops.ratesOf(state)[trade])
  return (
    <>
      <h2>Add a worker</h2>
      <label className="field"><span>Name</span><input id="hire-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <TradePick value={trade} set={setTrade} />
      <Pick label="Starts at" value={place} set={setPlace} options={[['camp', 'Labour camp'], ...ops.sites(state).map((s) => [s.id, s.name] as [PlaceId, string])]} />
      <Confirm next={ok ? ops.withHire(state, name.trim(), trade, place) : null}>{ok ? `Add ${name.trim()}, ${rate} a day` : 'Enter a name first'}</Confirm>
      <button className="textbtn lone" onClick={() => open({ kind: 'rates' })}>{cap(TRADE_NAME[trade][1])} get {rate} a day. Change</button>
    </>
  )
}

function Late() {
  const [item, setItem] = useState<Item>('cement')
  const [site, setSite] = useState<SiteId>('')
  const sites = useSites().filter((s) => s.stock[item]).map((s) => s.id)
  const at = sites.includes(site) ? site : sites[0]
  return (
    <>
      <h2>Delivery date</h2>
      <Pick label="Material" value={item} set={setItem} options={ITEMS.map((i) => [i, ITEM_NAME[i]])} />
      {at ? <><SitePick value={at} set={setSite} sites={sites} /><TruckDay key={at + item} site={at} item={item} /></> : <NoStock item={item} />}
    </>
  )
}
const NoStock = ({ item }: { item: Item }) => <p className="note">No site keeps {item}. Choose another material.</p>

/** Moves the next truck to a later or earlier working day. */
function TruckDay({ site, item }: { site: SiteId; item: Item }) {
  const { state } = useApp()
  const k = ops.stockAt(state, site, item)!
  const [move, setMove] = useState(1)
  const day = Math.max(1, k.days + move), change = day - k.days
  const label = (n: number) => ops.dateLabel(ops.calendarDays(n))
  return (
    <>
      <Stepper label="Truck comes" value={day} show={label(day)} set={(n) => setMove(n - k.days)} min={1} max={k.days + 6} />
      <p className="soft">It was due {label(k.days)}.</p>
      <Confirm next={change ? ops.withDelay(state, site, item, change) : null}>{change ? `Save, now due ${label(day)}` : 'No change yet'}</Confirm>
    </>
  )
}

/** Material that reached a site outside the planned truck. */
function Buy({ site: firstSite, item: firstItem }: { site?: SiteId; item?: Item }) {
  const { state } = useApp()
  const [item, setItem] = useState<Item>(firstItem ?? 'cement')
  const [site, setSite] = useState<SiteId>(firstSite ?? '')
  const [n, setN] = useState(0)
  const [paid, setPaid] = useState(0)
  const sites = useSites().filter((s) => s.stock[item]).map((s) => s.id)
  const at = sites.includes(site) ? site : sites[0]
  return (
    <>
      <h2>Material arrived</h2>
      <Pick label="Material" value={item} set={setItem} options={ITEMS.map((i) => [i, ITEM_NAME[i]])} />
      {at ? <SitePick value={at} set={setSite} sites={sites} /> : <NoStock item={item} />}
      <Digits id="buy-count" label={`How many ${ITEM_UNIT[item][1]}`} value={n} set={setN} most={6} />
      <Digits id="buy-paid" label="Paid today in rupees, if anything" value={paid} set={setPaid} />
      <Confirm next={n && at ? ops.withBought(state, at, item, n, paid) : null}>{!at ? 'Choose another material' : n ? `Add ${ops.qty(n, item)} to ${ops.site(state, at).name}` : 'Enter how many first'}</Confirm>
    </>
  )
}

/** A whole number, typed with or without commas. */
function Digits({ id, label, value, set, most = 9, big }: { id: string; label: string; value: number; set: (n: number) => void; most?: number; big?: boolean }) {
  return (
    <label className={`field ${big ? 'big' : ''}`}><span>{label}</span>
      <input id={id} inputMode="numeric" placeholder="0" autoComplete="off" value={value ? value.toLocaleString('en-IN') : ''} onChange={(e) => set(Number(e.target.value.replace(/\D/g, '').slice(0, most)))} />
    </label>
  )
}

function Stop({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const sites = useSites()
  const [site, setSite] = useState<SiteId>(first ?? sites[0].id)
  const [why, setWhy] = useState<string>('Rain')
  const [days, setDays] = useState(1)
  const now = ops.stopped(state, site)
  const same = now?.why === why && now.days === days
  return (
    <>
      <h2>Work stopped</h2>
      <SitePick value={site} set={setSite} />
      <Stopped site={site} />
      <Pick label="Why" value={why} set={setWhy} options={STOP_REASONS.map((r) => [r as string, r as string])} />
      <Stepper label="Working days stopped" value={days} set={setDays} min={1} max={24} />
      <p className="soft">Work starts again {ops.dateLabel(ops.calendarDays(days))}. Sundays don't count.</p>
      <Confirm next={same ? null : ops.withStop(state, site, why, days)}>{same ? 'No change yet' : now ? 'Save the change' : `Stop work at ${ops.site(state, site).name}`}</Confirm>
    </>
  )
}

/** Money nobody planned for, in either direction. */
function Bill() {
  const { state } = useApp()
  const [way, setWay] = useState<'out' | 'in'>('out')
  const [amount, setAmount] = useState(0)
  const [what, setWhat] = useState('')
  const [date, setDate] = useState(addDays(TODAY, 2))
  const [site, setSite] = useState<SiteId | 'none'>('none')
  const inDays = daysBetween(TODAY, date)
  const missing = !amount ? 'Enter an amount first' : what.trim().length < 2 ? 'Say what it is for' : !(inDays >= 0 && inDays <= 90) ? 'Pick a date in the next 90 days' : null
  return (
    <>
      <h2>New bill or payment</h2>
      <Pick label="Which way" value={way} set={setWay} options={[['out', 'We have to pay'], ['in', 'We will be paid']]} />
      <Digits big id="bill-amount" label="Amount in rupees" value={amount} set={setAmount} />
      <label className="field"><span>What is it for?</span><input id="bill-what" value={what} maxLength={40} placeholder={way === 'out' ? 'Crane repair' : 'Slab stage payment'} onChange={(e) => setWhat(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>Date</span><input id="bill-date" type="date" min={TODAY} max={addDays(TODAY, 90)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <Pick label="Which project" value={site} set={setSite} options={[['none', 'Whole company'], ...ops.sites(state).map((s) => [s.id, s.name] as [SiteId, string])]} />
      <Confirm next={missing ? null : ops.withBill(state, what.trim(), way === 'out' ? -amount : amount, inDays, site === 'none' ? undefined : site)}>
        {missing ?? `Save ${ops.rupees(amount)} ${way === 'out' ? 'to pay' : 'coming in'} ${ops.dateLabel(inDays).replace('Today', 'today')}`}
      </Confirm>
    </>
  )
}

/** A project that begins today. It joins every screen at once: map, crew, stock, money and calendar. */
function Start() {
  const { state } = useApp()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<Site['kind']>('flats')
  const [stop, setStop] = useState('Boisar')
  const [where, setWhere] = useState('')
  const [budget, setBudget] = useState(0)
  const [finish, setFinish] = useState(addDays(TODAY, 182))
  const [need, setNeed] = useState(() => Object.fromEntries(TRADES.map((t) => [t, 0])) as Record<Trade, number>)
  const [use, setUse] = useState<Record<Item, number>>({ cement: 0, steel: 0, blocks: 0 })
  const [truck, setTruck] = useState(2)
  const title = name.trim()
  const used = ITEMS.filter((i) => use[i])
  const { spot, problem } = readSpot(where)
  const missing = title.length < 2 ? 'Enter a name first' : ops.sites(state).some((s) => s.name.toLowerCase() === title.toLowerCase()) ? 'That name is already used'
    : problem ? 'Check the location first' : !budget ? 'Enter the budget first' : !(finish > TODAY && finish <= lastDate()) ? 'Pick a later handover date' : null
  const next = missing ? null : ops.withSite(state, {
    name: title, kind, project: KIND_NAME[kind], stop, spot, railMin: STOPS.find(([n]) => n === stop)![1], need, budget, finish,
    stock: Object.fromEntries(used.map((i) => [i, { have: 0, perDay: use[i], days: truck }])),
  })
  return (
    <>
      <h2>New site</h2>
      <label className="field"><span>Name</span><input id="site-name" value={name} maxLength={24} placeholder="Umroli flats" onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <div className="sitefields">
        <label className="field"><span>Building type</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as Site['kind'])}>
            {Object.entries(KIND_NAME).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
        <label className="field"><span>Nearest station</span>
          <select value={stop} onChange={(e) => { setStop(e.target.value); if (!spot || nearLine(spot)) setWhere('') }}>
            {STOPS.map(([n]) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <SpotPick optional station={stop} sign={<span className="plate">{title || 'New site'}</span>} text={where} set={(t) => {
        setWhere(t)
        const point = readSpot(t).spot
        if (point && nearLine(point)) setStop(nearestStation(point))
      }} />
      <Digits big id="site-budget" label="Budget in rupees" value={budget} set={setBudget} />
      <label className="field"><span>Handover date</span><input id="site-finish" type="date" min={addDays(TODAY, 1)} max={lastDate()} value={finish} onChange={(e) => setFinish(e.target.value)} /></label>
      <section className="part steppers">
        <h3>People needed today</h3>
        {TRADES.map((t) => <Stepper key={t} label={cap(TRADE_NAME[t][1])} value={need[t]} set={(n) => setNeed({ ...need, [t]: n })} min={0} max={50} />)}
      </section>
      <section className="part steppers">
        <h3>Material used a day</h3>
        {ITEMS.map((i) => <Stepper key={i} label={i === 'blocks' ? ITEM_NAME[i] : `${ITEM_NAME[i]}, ${ITEM_UNIT[i][1]}`} value={use[i]} set={(n) => setUse({ ...use, [i]: n })} min={0} max={5000} step={i === 'cement' ? 5 : 50} />)}
        {used.length > 0 && <Stepper label="First truck" value={truck} show={ops.dateLabel(ops.calendarDays(truck))} set={setTruck} min={1} max={12} />}
      </section>
      <Confirm next={next}>{missing ?? `Start ${title}`}</Confirm>
    </>
  )
}

function Payment({ id: first }: { id?: string }) {
  const { state } = useApp()
  const list = ops.payments(state)
  const [id, setId] = useState(first ?? list[0]?.id ?? 'school')
  const [move, setMove] = useState(2)
  const [mode, setMode] = useState<'move' | 'pay'>('move')
  const row = list.find((r) => r.id === id) ?? list[0]
  const [payAmt, setPayAmt] = useState(() => (row ? Math.abs(row.amount) : 0))
  if (!row) return <><h2>Payment date</h2><p className="soft">No unpaid bills or payments on the list.</p></>
  const day = Math.max(0, row.inDays + move), change = day - row.inDays
  const capped = Math.min(Math.abs(row.amount), Math.max(0, payAmt))
  return (
    <>
      <h2>Payment & settlement</h2>
      <Pick label="Which payment" value={row.id} set={(p) => { setId(p); setMove(2); const found = list.find((x) => x.id === p); setPayAmt(found ? Math.abs(found.amount) : 0) }} options={list.map((c) => [c.id, c.what])} />
      <Pick label="Action" value={mode} set={setMode} options={[['move', 'Change date'], ['pay', row.amount < 0 ? 'Mark paid today' : 'Mark received today']]} />
      {mode === 'move' ? (
        <>
          <Stepper label={row.amount < 0 ? 'We pay' : 'We are paid'} value={day} show={ops.dateLabel(day)} set={(n) => setMove(n - row.inDays)} min={0} max={row.inDays + 14} />
          <p className="soft">{ops.rupees(Math.abs(row.amount))}, was {ops.dateLabel(row.inDays).replace('Today', 'today')}.</p>
          <Confirm next={change ? ops.withLatePayment(state, row.id, change) : null}>{change ? 'Save the new date' : 'No change yet'}</Confirm>
        </>
      ) : (
        <>
          <Digits big id="pay-amount" label={`Amount ${row.amount < 0 ? 'paid' : 'received'} today (max ${ops.rupees(Math.abs(row.amount))})`} value={payAmt} set={setPayAmt} />
          <p className="soft">{capped < Math.abs(row.amount) ? `${ops.rupees(Math.abs(row.amount) - capped)} stays scheduled for ${ops.dateLabel(row.inDays).replace('Today', 'today')}.` : 'Settles the full balance today.'}</p>
          <Confirm next={capped > 0 ? ops.withBillPaid(state, row.id, capped) : null}>{capped > 0 ? `Save ${ops.rupees(capped)} ${row.amount < 0 ? 'paid' : 'received'}` : 'Enter an amount first'}</Confirm>
        </>
      )}
    </>
  )
}

function Expense({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const all = useSites()
  const [site, setSite] = useState<SiteId>(first ?? all[0].id)
  const [kind, setKind] = useState<string>('Transport')
  const [amount, setAmount] = useState(0)
  return (
    <>
      <h2>Money spent</h2>
      <Digits big id="expense-amount" label="Amount in rupees" value={amount} set={setAmount} />
      <SitePick value={site} set={setSite} />
      <Pick label="Spent on" value={kind} set={setKind} options={EXPENSE_KINDS.map((k) => [k as string, k as string])} />
      <Confirm next={amount ? ops.withExpense(state, site, kind, amount) : null}>{amount ? `Save ${ops.rupees(amount)}` : 'Enter an amount first'}</Confirm>
    </>
  )
}

function Progress({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(state, site)
  const p = ops.project(state, site)
  const [done, setDone] = useState(p.done)
  return (
    <>
      <h2>{s.name} progress</h2>
      <div className="soft"><Bars done={done} spent={p.spentPct} /></div>
      <Stepper label="Built" value={done} set={setDone} min={0} max={100} unit="%" />
      <p className="soft">Planned by now: {s.planned}%.</p>
      <Handover site={site} preview={done !== p.done ? ops.withProgress(state, site, done) : state} />
      <Confirm next={done !== p.done ? ops.withProgress(state, site, done) : null}>{done !== p.done ? `Save ${done}% built` : 'No change yet'}</Confirm>
    </>
  )
}

function StockSheet({ site, item }: { site: SiteId; item: Item }) {
  const { state, open } = useApp()
  const k = ops.stockAt(state, site, item)!
  const [mode, setMode] = useState<'use' | 'late'>('use')
  const step = item === 'cement' ? 5 : 50
  const [used, setUsed] = useState(k.today)
  return (
    <>
      <h2>{ITEM_NAME[item]} at {ops.site(state, site).name}</h2>
      <dl className="trio">
        <div><dt>In store</dt><dd>{k.have.toLocaleString('en-IN')} <small>{ITEM_UNIT[item][1]}</small></dd></div>
        <div><dt>Used a day</dt><dd>{k.perDay.toLocaleString('en-IN')}</dd></div>
        <div><dt>Next truck</dt><dd>{cap(k.truck).slice(0, 3)}</dd></div>
      </dl>
      {k.short > 0 && <StockFix site={site} item={item} />}
      <Pick label="Record" value={mode} set={setMode} options={[['use', "Today's use"], ['late', 'Truck date']]} />
      {mode === 'use' ? (
        <>
          <Stepper label="Used today" value={used} set={setUsed} min={0} max={k.have} step={step} />
          <Confirm next={used !== k.today ? ops.withUse(state, site, item, used) : null}>{used !== k.today ? `Save ${ops.qty(used, item)} used` : 'No change yet'}</Confirm>
        </>
      ) : <TruckDay site={site} item={item} />}
      <button className="textbtn lone" onClick={() => open({ kind: 'buy', site, item })}>Add {ITEM_NAME[item].toLowerCase()} that arrived</button>
    </>
  )
}

/** Agreed handover, and where the project is heading. */
function Handover({ site, preview }: { site: SiteId; preview?: ops.State }) {
  const { state } = useApp()
  const f = ops.finishDate(preview ?? state, site)
  const slip = (f.late ?? 0) > 0
  return (
    <p className="handline">
      <span>Handover<b>{shortDate(f.planned, true)}</b></span>
      <span className={slip ? 'bad' : 'ok'}>{f.finished ? 'Finished' : f.likely ? <>{slip ? `${f.late} days late at this pace` : 'On time at this pace'}<b>{slip ? shortDate(f.likely, true) : ''}</b></> : 'No progress yet'}</span>
    </p>
  )
}

function AddDate({ date: first }: { date?: string }) {
  const { state, role, me } = useApp()
  const sites = useSites(), office = role !== 'supervisor'
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(first ?? addDays(TODAY, 1))
  const [site, setSite] = useState<SiteId | 'none'>(office ? 'none' : sites[0]?.id ?? 'none')
  const ok = title.trim().length > 1 && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= TODAY && date <= lastDate()
  const same = calendar(state).filter((e) => e.date === date && (office || (!!e.site && me.sites.includes(e.site) && !e.payment)))
  return (
    <>
      <h2>Add a date</h2>
      <label className="field"><span>What is it?</span><input id="date-title" value={title} maxLength={40} placeholder="Client visit" onChange={(e) => setTitle(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>Date</span><input id="date-day" type="date" min={TODAY} max={lastDate()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <Pick label="Site" value={site} set={setSite} options={[...(office ? [['none', 'All sites'] as [SiteId, string]] : []), ...sites.map((s) => [s.id, s.name] as [SiteId, string])]} />
      {same.length > 0 && <p className="soft sameday">Also that day: {ops.listOf([...new Set(same.map((e) => e.title))].slice(0, 4))}.</p>}
      <Confirm quiet next={ok ? ops.withEvent(state, date, title.trim(), site === 'none' ? undefined : site) : null}>{ok ? `Save for ${longDate(date)}` : title.trim().length > 1 ? 'Pick a date in the next three years' : 'Say what it is first'}</Confirm>
    </>
  )
}
