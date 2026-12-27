// Site detail sheet, crew breakdown, stoppage banner, and quick-fix suggestion rows.
import { useState } from 'react'
import { ITEM_NAME, TRADES, TRADE_NAME, type Item, type PlaceId, type SiteId, type Trade } from '../domain/data'
import { ClipboardArt, ItemArt, Portrait } from '../components/Art'
import { Hat } from '../components/Hat'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { ofSite, usePhotos } from '../services/photos'
import { Face, SitePicture } from '../components/SitePhotos'
import { Location } from '../maps/SiteMap'
import { PointFacts, PointPicture, Slider } from '../components/Timeline'
import { cap, hour, pctSpent, Plate, useApp } from '../app/shared'
import { useLang } from '../services/i18n'
import { itemWord, say, tradeWord } from '../services/words'
import { Came } from './people'
import { Handover, HandoverAction } from './site-forms'

export function Place({ place }: { place: PlaceId }) {
  useLang()
  const { state, open, money, role } = useApp()
  const office = role !== 'supervisor'
  const [picked, setPicked] = useState<number | null>(null)
  if (place === 'camp') return <Camp />
  const points = ops.timeline(state, place), now = points.findIndex((x) => x.when === 'now')
  const at = Math.min(picked ?? now, points.length - 1)
  const slider = points.length > 1 && <Slider points={points} at={at} set={(i) => setPicked(i === now ? null : i)} />
  if (at !== now) {
    return (
      <>
        <div className="banner"><PointPicture key={points[at].date} site={place} point={points[at]} /></div>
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
  const gaps = place === 'camp' ? [] : TRADES.filter((t) => ops.cell(state, place, t).short > 0)
  const heavy = p.spentPct - p.done > 5
  return (
    <>
      <div className="banner"><SitePicture site={place} /><PhotoButton site={place} /></div>
      <h2 className="where"><Plate site={place} /></h2>
      {slider}
      <div className="work editable"><p><strong>{ops.workToday(state, place)}</strong>{s.project}</p>{!ops.stopped(state, place) && <button className="textbtn" onClick={() => open({ kind: 'work', site: place })}>{say('Change', 'बदला', 'बदलें')}</button>}</div>
      <dl className="trio">
        <div><dt>{ops.hasReported(state, place) ? say('In today', 'आज हजर', 'आज हाज़िर') : say('Expected', 'अपेक्षित', 'अपेक्षित')}</dt><dd className={here < need ? 'bad' : ''}>{here}{need > 0 && <small> {say('of', 'पैकी', 'में से')} {need}</small>}{gaps.length > 0 && here >= need && <small className="bad"> · {say('some trades short', 'काही कामगार कमी', 'कुछ काम के लोग कम')}</small>}</dd></div>
        <div><dt>{say('Built', 'पूर्ण', 'पूरा')}</dt><dd>{p.done}%</dd></div>
        {money ? <div><dt>{say('Spent', 'खर्च', 'खर्च')}</dt><dd className={heavy ? 'bad' : ''}>{pctSpent(p.spentPct, p.spent)}{p.spent > 0 && <small> · {ops.crore(p.spent)}</small>}</dd></div> : <div><dt>{say('Planned', 'नियोजित', 'योजना')}</dt><dd>{s.planned}%</dd></div>}
      </dl>
      <Stopped site={place} />
      <Fixes site={place} />
      <div className="quick">
        <button onClick={() => open({ kind: 'attendance', site: place })}><i><Icon name="roll" /></i>{say('Attendance', 'हजेरी', 'हाज़िरी')}</button>
        <button onClick={() => open({ kind: 'progress', site: place })}><i><Icon name="rise" /></i>{say('Progress', 'प्रगती', 'प्रगति')}</button>
        <button onClick={() => open({ kind: 'expense', site: place })}><i><Icon name="rupee" /></i>{say('Expense', 'खर्च', 'खर्च')}</button>
        <button onClick={() => open({ kind: 'date' })}><i><Icon name="calendar" /></i>{say('Add date', 'तारीख', 'तारीख')}</button>
        <button onClick={() => open({ kind: 'stop', site: place })}><i><Icon name="pause" /></i>{say('Stop work', 'काम बंद', 'काम बंद')}</button>
      </div>
      <Location site={place} />
      <section className="part">
        <h3>{say('Crew', 'कामगार', 'टीम')}</h3>
        <ul className="crewlist">{TRADES.map((t) => <CrewRow key={t} place={place} trade={t} />)}</ul>
        {!need && !here && <p className="soft">{say('Nobody here yet.', 'इथे अजून कोणी नाही.', 'यहाँ अभी कोई नहीं.')}</p>}
        {office && <p className="acts">
          <button className="textbtn" onClick={() => open({ kind: 'hire', site: place })}>{say('Add workers', 'कामगार जोडा', 'मज़दूर जोड़ें')}</button>
          <button className="textbtn" onClick={() => open({ kind: 'editsite', site: place })}>{say('People needed', 'किती माणसे हवीत', 'कितने लोग चाहिए')}</button>
          {role === 'owner' && <button className="textbtn" onClick={() => open({ kind: 'team' })}>{say('Add a supervisor', 'सुपरवायझर जोडा', 'सुपरवाइज़र जोड़ें')}</button>}
        </p>}
      </section>
      <section className="part">
        <h3>{say('Material', 'साहित्य', 'सामान')}</h3>
        <ul className="list stocklines">
          {ops.items(state).map((i) => {
            const k = ops.stockAt(state, place, i)
            return k && (
              <li key={i}><button onClick={() => open({ kind: 'stock', site: place, item: i })}>
                <span className="mini stock"><ItemArt item={i} /></span>
                <span className="main"><b>{itemWord(i)}</b><span className={k.short ? 'bad' : ''}>{k.short ? say(`Runs out before ${k.truck}`, `${k.truck} पूर्वी संपेल`, `${k.truck} से पहले खत्म`) : say(`Lasts until ${cap(k.truck)}`, `${cap(k.truck)} पर्यंत पुरेल`, `${cap(k.truck)} तक चलेगा`)}</span></span>
                <span className="end">{ops.qty(k.have, i)}</span>
              </button></li>
            )
          })}
        </ul>
        <button className="textbtn" onClick={() => open({ kind: 'buy', site: place })}>{say('Material arrived', 'साहित्य आले', 'सामान आया')}</button>
      </section>
      <section className="part">
        <h3>{say('Finish', 'पूर्णता', 'समाप्ति')}</h3>
        <Handover site={place} />
        <HandoverAction site={place} />
        {money && <p className="line"><span>{say('Wages today', 'आजची मजुरी', 'आज की मज़दूरी')}</span><b>{ops.rupees(ops.wagesAt(state, place))}</b></p>}
        {money && <p className="line"><span>{say('All costs added today', 'आजचा एकूण खर्च', 'आज का कुल खर्च')}</span><b>{ops.rupees(p.today)}</b></p>}
        {money && (
          <p className="line">
            <span>{say('Projected final cost (EAC)', 'अंदाजे एकूण खर्च (EAC)', 'अनुमानित कुल लागत (EAC)')}</span>
            <b className={p.overBudget > 0 ? 'bad' : p.projectedCost !== null ? 'ok' : 'soft'}>
              {p.projectedCost !== null
                ? `${ops.crore(p.projectedCost)}${p.cpi !== null ? ` · CPI ${p.cpi.toFixed(2)}` : ''}`
                : say('Available at 10% built', '10% कामानंतर उपलब्ध', '10% काम के बाद उपलब्ध')}
            </b>
          </p>
        )}
        {office && <button className="textbtn lone" onClick={() => open({ kind: 'editsite', site: place })}>{say('Edit or remove this site', 'साईट बदला किंवा काढा', 'साइट बदलें या हटाएँ')}</button>}
      </section>
    </>
  )
}


export function Stopped({ site }: { site: SiteId }) {
  const { state, act } = useApp()
  const stop = ops.stopped(state, site)
  if (!stop) return null
  return (
    <div className="fix unsure">
      <strong>Stopped for {stop.days} {stop.days === 1 ? 'day' : 'days'}, {stop.why.toLowerCase()}</strong>
      <p>{ops.headcount(state, site)} people are paid for today and free to send to other sites.</p>
      <button className="btn" onClick={() => act(ops.withStop(state, site, stop.why, 0))}>{say('Work has started again', 'काम पुन्हा सुरू झाले', 'काम फिर शुरू हुआ')}</button>
    </div>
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
      <p className="work"><strong>{n ? `${n} free to send` : 'Everyone is placed'}</strong>{say('Not sent to a site yet', 'अजून साईटवर पाठवले नाहीत', 'अभी साइट पर नहीं भेजे')}</p>
      <ul className="crewlist">{TRADES.map((t) => <CrewRow key={t} place="camp" trade={t} start />)}</ul>
      <p className="line first"><span>{say("Paid to wait today", "आज थांबण्याची मजुरी", "आज इंतज़ार की मज़दूरी")}</span><b>{ops.rupees(ops.wagesAt(state, 'camp'))}</b></p>
    </>
  )
}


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
          <b>{cap(tradeWord(trade, true))}</b>
          {c.short > 0 ? <span className="bad">{c.short} {say('short', 'कमी', 'कम')}</span> : place !== 'camp' && c.spare > 0 ? <span className="way">{c.spare} {say('spare', 'जादा', 'अतिरिक्त')}</span> : null}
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
          {Array.from({ length: c.short }, (_, i) => <div key={i}><Hat trade={trade} empty /><span className="bad">{say("Missing", "कमी", "कम")}</span></div>)}
        </div>
      )}
    </li>
  )
}


function Fixes({ site }: { site: SiteId }) {
  const { state, open, role } = useApp()
  const office = role !== 'supervisor'
  const every = ops.siteDecisions(state, site)
  // With no workers at all, the way to fill a gap is to add someone, not to move them.
  const nobody = office && !ops.everyone(state).length, gaps = every.filter((d) => d.kind === 'gap')
  const list = nobody ? every.filter((d) => d.kind !== 'gap') : every
  const reported = ops.hasReported(state, site)
  if (!every.length && reported) return null
  const all = ops.fixAll(state, site)
  const lost = Math.max(0, ...list.map((d) => (d.kind === 'gap' ? d.cost : 0)))
  const risk = list.find((d) => d.kind === 'gap' && d.cost === lost && lost > 0)
  return (
    <section className="fixes">
      <h3>{list.length + (reported ? 0 : 1) + (nobody && gaps.length ? 1 : 0)} {say('to fix', 'सुधारणे बाकी', 'ठीक करना बाकी')}</h3>
      {risk?.kind === 'gap' && <p className="risk">{ops.stakes(state, site, risk.trade).risk}</p>}
      <ul>
        {!reported && (
          <li><div className="fixrow">
            <span className="mini roll"><ClipboardArt /></span>
            <span className="main"><b>{say('Attendance not sent', 'हजेरी पाठवली नाही', 'हाज़िरी नहीं आई')}</b><span>{say("Its workers can't be sent elsewhere until then", 'तोपर्यंत इथले कामगार दुसरीकडे पाठवता येत नाहीत', 'तब तक यहाँ के मज़दूर कहीं और नहीं भेज सकते')}</span></span>
            <button className="btn small" onClick={() => open({ kind: 'attendance', site })}>{say('Mark', 'नोंदवा', 'लगाएँ')}</button>
          </div></li>
        )}
        {nobody && gaps.length > 0 && (
          <li><div className="fixrow">
            <span className="fixinfo"><Portrait trade={gaps[0].trade} /><span className="main"><b>{gaps.reduce((n, d) => n + d.short, 0)} people needed</b><span>{gaps.map((d) => ops.count(d.short, d.trade)).join(', ')}</span></span></span>
            <button className="btn small" onClick={() => open({ kind: 'hire', site })}>{say("Add workers", "कामगार जोडा", "मज़दूर जोड़ें")}</button>
          </div></li>
        )}
        {list.map((d) => (d.kind === 'gap' ? <GapRow key={d.trade} site={site} trade={d.trade} short={d.short} /> : <StockRow key={d.item} site={site} item={d.item} />))}
      </ul>
      {!office && list.length > 0 && <p className="soft">{say("The office sees this too, and decides who and what to send.", "ऑफिसलाही हे दिसते. कोणाला व काय पाठवायचे ते ते ठरवतात.", "ऑफ़िस भी यह देखता है और तय करता है कि किसे और क्या भेजना है।")}</p>}
      {office && all && list.length > 1 && all.steps > 1 && (
        <button className="btn go" onClick={() => open({ kind: 'preview', title: `Fix ${ops.site(state, site).name}`, next: all.after, cta: `Confirm, ${ops.rupees(all.cost)}` })}>
          {all.left ? say(`Send ${all.what}`, `${all.what} पाठवा`, `${all.what} भेजें`) : say("Fix all", "सर्व सोडवा", "सब ठीक करें")}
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
      <span className="main"><b>{ITEM_NAME[item]} <em>{ops.qty(k.short, item)} {say("short", "कमी", "कम")}</em></b><span>{!office ? say(`Runs out before ${cap(k.truck)}`, `${cap(k.truck)} आधी संपेल`, `${cap(k.truck)} से पहले खत्म होगा`) : from ? say(`${from.name} can spare it, ${ops.rupees(ops.costsOf(state).tempoTrip)}`, `${from.name} देऊ शकते, ${ops.rupees(ops.costsOf(state).tempoTrip)}`, `${from.name} दे सकती है, ${ops.rupees(ops.costsOf(state).tempoTrip)}`) : ops.sites(state).length > 1 ? say("No site can spare it. Ask for an early truck", "कोणत्याही साईटकडे जास्त नाही. ट्रक लवकर मागवा", "किसी साइट पर फ़ालतू नहीं। ट्रक जल्दी मँगाएँ") : say(`Needed before the truck on ${cap(k.truck)}`, `${cap(k.truck)} च्या ट्रकआधी लागेल`, `${cap(k.truck)} के ट्रक से पहले चाहिए`)}</span></span>
      {office && !from && <button className="btn small" onClick={() => open({ kind: 'stock', site, item })}>Fix</button>}
      {office && from && <button className="btn small" onClick={() => open({ kind: 'preview', title: `Send ${ITEM_NAME[item].toLowerCase()} to ${ops.site(state, site).name}`, next: ops.withStock(state, from.id, site, item, k.short), cta: `Confirm, send ${ops.qty(k.short, item)}` })}>{say("Send", "पाठवा", "भेजें")}</button>}
    </div></li>
  )
}

function GapRow({ site, trade, short }: { site: SiteId; trade: Trade; short: number }) {
  const { state, open, role } = useApp()
  const [others, setOthers] = useState(false)
  if (role === 'supervisor') {
    return (
      <li><div className="fixrow"><span className="fixinfo"><Portrait trade={trade} />
        <span className="main"><b>{cap(TRADE_NAME[trade][short === 1 ? 0 : 1])} <em>{short} short</em></b><span>{ops.cell(state, site, trade).crew.length} here, {ops.cell(state, site, trade).need} needed. {ops.stakes(state, site, trade).risk}</span></span>
      </span></div></li>
    )
  }
  const ids = ops.suggest(state, site, trade)
  const { need, crew } = ops.cell(state, site, trade)
  // People of this trade elsewhere who can't be picked until their own site has sent attendance.
  const waiting = ops.everyone(state).filter((w) => (w.trade === trade || w.also === trade) && ops.isIn(state, w) && ops.whereIs(state, w) !== site && !ops.canMove(state, w)
    // Only those near enough to get here today are worth chasing.
    && ops.travelMin(state, ops.whereIs(state, w), site) <= ops.SAME_DAY)
  const held = [...new Set(waiting.map((w) => ops.whereIs(state, w)))]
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
          <span>{ids.length ? `${ops.listOf(ids.map((i) => ops.firstName(state, i)))} by ${hour(Math.max(...last!.moves.map((m) => m.arrives)))}, ${ops.rupees(ops.actionCost(last!))}` : `${crew.length} here, ${need} needed. ${waiting.length ? `${waiting.length} at ${ops.listOf(held.map((h) => ops.placeName(state, h)))} can't be picked until attendance is marked there.` : 'No one near enough is spare.'}`}{people.length > 0 && <u>{others ? 'Hide' : ids.length ? 'Others' : 'See who'}</u>}</span>
        </span>
        </button>
        {ids.length === 0 && <button className="btn small" onClick={() => open({ kind: 'hire', site, trade })}>Add {TRADE_NAME[trade][0]}</button>}
        {ids.length > 0 && <button className="btn small" onClick={() => open({ kind: 'preview', title: `Send ${ids.length} to ${ops.site(state, site).name}`, next: plan, cta: `Confirm, send ${ids.length}` })}>Send {ids.length}</button>}
      </div>
      {ids.length === 0 && (
        <p className="acts">
          {held.slice(0, 2).map((h) => h !== 'camp' && <button key={h} className="textbtn" onClick={() => open({ kind: 'attendance', site: h })}>{say(`Mark ${ops.placeName(state, h)} attendance`, `${ops.placeName(state, h)} ची हजेरी घ्या`, `${ops.placeName(state, h)} की हाज़िरी लें`)}</button>)}
          <button className="textbtn" onClick={() => open({ kind: 'preview', title: `${ops.site(state, site).name}: ${crew.length} ${TRADE_NAME[trade][crew.length === 1 ? 0 : 1]} is enough`, next: ops.withNeed(state, site, trade, -short), cta: 'Confirm' })}>Only {crew.length} needed</button>
        </p>
      )}
      {others && (
        <div className="otherlist">
          <p className="why">
            {best.map((c) => `${c.worker.name.split(' ')[0]} is ${c.from === 'camp' ? 'free at the camp' : `spare at ${ops.placeName(state, c.from)}`}${c.secondSkill ? ` and also works as a ${TRADE_NAME[trade][0]}` : ''}.`).join(' ')}
            {best.length > 0 && ' We prioritise availability, then trade and travel time.'}
          </p>
          <div className="chooseworker"><strong>{say("Tap to send", "पाठवण्यासाठी दाबा", "भेजने के लिए दबाएँ")}</strong><span>{people.some((c) => c.worker.samplePast) ? say("Sample attendance", "नमुना हजेरी", "नमूना हाज़िरी") : say("Past attendance", "मागील हजेरी", "पिछली हाज़िरी")}</span></div>
          <ul className="list">
            {people.slice(0, 8).map((c) => (
              <li key={c.worker.id}>
                <button onClick={() => open({ kind: 'preview', title: `Send ${c.worker.name} to ${ops.site(state, site).name}`, next: ops.withMoves(state, site, trade, [c.worker.id]), cta: `Confirm, send ${c.worker.name.split(' ')[0]}` })}>
                  <Face worker={c.worker} trade={c.worker.trade} />
                  <span className="main"><b>{c.worker.name}</b><span className={c.leavesShort ? 'bad' : ''}>{c.leavesShort ? say(`Leaves ${ops.placeName(state, c.from)} short`, `${ops.placeName(state, c.from)} मध्ये कमी पडेल`, `${ops.placeName(state, c.from)} में कमी होगी`) : `Free at ${c.from === 'camp' ? 'the camp' : ops.placeName(state, c.from)}`}</span><Came worker={c.worker} kind={ops.site(state, site).kind} /></span>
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

export function StockFix({ site, item }: { site: SiteId; item: Item }) {
  const { state, open, role } = useApp()
  const k = ops.stockAt(state, site, item)!
  const from = ops.stockSource(state, site, item)
  return (
    <div className="fix">
      <strong>{ITEM_NAME[item]} runs out before {cap(k.truck)}</strong>
      <p>{ops.qty(k.have, item)} left, {ops.qty(k.short, item)} short.</p>
      {role === 'supervisor' ? <p>{say("The office sees this too. If the truck comes early, record it below.", "ऑफिसलाही हे दिसते. ट्रक लवकर आला तर खाली नोंदवा.", "ऑफ़िस भी यह देखता है। ट्रक जल्दी आए तो नीचे दर्ज करें।")}</p> : from ? (
        <button className="btn go" onClick={() => open({ kind: 'preview', title: `Transfer ${ITEM_NAME[item].toLowerCase()}`, next: ops.withStock(state, from.id, site, item, k.short), cta: `Confirm, send ${ops.qty(k.short, item)}` })}>
          Send {ops.qty(k.short, item)} from {from.name}<span>One tempo trip, {ops.rupees(ops.costsOf(state).tempoTrip)}. {from.name} still lasts until its own truck.</span>
        </button>
      ) : (
        <>
          <p>{ops.sites(state).length > 1 ? 'No site can spare this much. ' : ''}Ask the supplier to come early, or add what is already there.</p>
          <button className="btn go" onClick={() => open({ kind: 'buy', site, item })}>{say("Add material at the site", "साईटवर साहित्य नोंदवा", "साइट पर सामान दर्ज करें")}</button>
        </>
      )}
    </div>
  )
}
