import { WorkerCalendar } from './worker-calendar'
// Worker profile, shift/overtime attendance, past work history, and hiring dialogs.
import { Digits } from './helpers'
import { cleanPhone, Reach } from '../app/reach'
import { useRef, useState } from 'react'
import { TRADES, TRADE_NAME, type PlaceId, type Site, type SiteId, type Trade, type Worker, toPayday } from '../domain/data'
import { monthYear } from '../domain/dates'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { ofWorker, usePhotos } from '../services/photos'
import { Face } from '../components/SitePhotos'
import { cap, Confirm, hour, Pick, Stepper, TradePick, useApp, useSites } from '../app/shared'
import { say, tradeWord } from '../services/words'
import { sent } from './helpers'
import { SayAttendance } from './say'
import type { Heard } from '../voice/heard'

function FaceButton({ worker }: { worker: Worker }) {
  const { open } = useApp()
  const has = usePhotos(ofWorker(worker)).length > 0
  return (
    <button className="facebtn" aria-label={has ? `Change ${worker.name}'s photo` : `Add a photo of ${worker.name}`} onClick={() => open({ kind: 'photos', of: { worker: worker.id } })}>
      <Face worker={worker} trade={worker.trade} /><i><Icon name="camera" /></i>
    </button>
  )
}

export function Person({ id }: { id: number }) {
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
  const choices = ops.working(state).filter((s) => s.id !== at).map((s) => ({ s, p: ops.tryMove(state, id, s.id) }))
    .map((c) => ({ ...c, good: c.p.fills && !c.p.late && !c.p.leavesShort }))
    .sort((a, b) => Number(b.good) - Number(a.good) || Number(b.p.fills) - Number(a.p.fills) || a.p.move.arrives - b.p.move.arrives)
  return (
    <>
      <div className="face">
        <FaceButton worker={w} />
        <h2>{w.name}</h2>
        <p>{cap(tradeWord(w.trade, false))}{w.also && ` · ${tradeWord(w.also, false)}`} · {at === 'camp' ? say('Labour camp', 'कामगार कॅम्प', 'मज़दूर कैंप') : ops.site(state, at).name}{w.phone && <> · <a className="textbtn" href={`tel:${w.phone.replace(/[^\d+]/g, '')}`}>{w.phone}</a></>}</p>
      </div>
      {w.phone ? <p className="line"><span>{w.phone}</span><Reach phone={w.phone} name={w.name} /></p>
        : null}
      <dl className="trio">
        {money && <div><dt>{say('Day rate', 'दिवसाचा दर', 'दिहाड़ी')}</dt><dd>{ops.rupees(ops.rateOf(state, w))}</dd></div>}
        <div><dt>{say('Days this week', 'या आठवड्याचे दिवस', 'इस हफ़्ते के दिन')}</dt><dd>{ops.daysWorked(state, w)}</dd></div>
        {money ? <div><dt>{toPayday() ? 'Due so far' : 'Due today'}</dt><dd>{ops.rupees(ops.weekPay(state, w))}</dd></div> : <div><dt>{say('Today', 'आज', 'आज')}</dt><dd>{statusNow === 'full' ? say('In', 'आले', 'आए') : statusNow === 'half' ? say('Half', 'अर्धा', 'आधा') : say('Absent', 'गैरहजर', 'गैरहाज़िर')}</dd></div>}
      </dl>
      {role !== 'supervisor' && (
        <div className="quickrow">
          <button className="textbtn" onClick={() => open({ kind: 'editworker', worker: id })}>{w.phone ? say('Edit or remove', 'बदला किंवा काढा', 'बदलें या हटाएँ') : say('Add phone, edit or remove', 'फोन जोडा किंवा बदला', 'फ़ोन जोड़ें या बदलें')}</button>
          {money && <Advance id={id} />}
        </div>
      )}
      <WorkerCalendar worker={w} />
      <PastWork worker={w} />
      {move && <p className="note">Sent to {ops.site(state, move.to).name}, there by {ops.clock(move.arrives)}.</p>}
      {!here && <p className="note bad">{say('Absent today.', 'आज गैरहजर.', 'आज गैरहाज़िर।')}</p>}
      {statusNow === 'half' && <p className="note">{say('Marked half day today', 'आज अर्धा दिवस', 'आज आधा दिन')}{money && ` (${ops.rupees(ops.rateOf(state, w) * 0.5)})`}.</p>}
      {otNow > 0 && <p className="note">{say('Overtime today', 'आजचा ओव्हरटाईम', 'आज का ओवरटाइम')}: +{otNow}h{money && ` (${ops.rupees(ops.otPay(state, w.trade, otNow, ops.rateOf(state, w)))})`}.</p>}
      {here && !move && !ops.canMove(state, w) && <p className="note">{ops.placeName(state, at)} hasn't sent attendance, so {ops.firstName(state, id)} can't be moved yet.</p>}
      <section className="part person-att">
        <h3>{say("Today's attendance & overtime", 'आजची हजेरी आणि ओव्हरटाईम', 'आज की हाज़िरी और ओवरटाइम')}</h3>
        <Pick label={say('Shift', 'शिफ्ट', 'शिफ्ट')} value={status} set={(s) => { setStatus(s); if (s === 'absent') setOt(0) }} options={[['full', say('Full day', 'पूर्ण दिवस', 'पूरा दिन')], ['half', say('Half day', 'अर्धा दिवस', 'आधा दिन')], ['absent', say('Absent', 'गैरहजर', 'गैरहाज़िर')]]} />
        {status !== 'absent' && <Stepper label={say('Overtime hours (1.5×)', 'ओव्हरटाईम तास (1.5×)', 'ओवरटाइम घंटे (1.5×)')} value={ot} set={setOt} min={0} max={8} unit="h" />}
        {detailChanged && <button className="btn go" onClick={() => act(ops.withMarkDetail(state, id, status, ot))}>{say('Save attendance', 'हजेरी जतन करा', 'हाज़िरी सहेजें')}{ot > 0 && money ? ` (+${ops.rupees(ops.otPay(state, w.trade, ot, ops.rateOf(state, w)))})` : ''}</button>}
      </section>
      {free && (
        <>
          <h3 className="ask">{move ? say('Send on to', 'पुढे पाठवा', 'आगे भेजें') : say('Send to', 'येथे पाठवा', 'यहाँ भेजें')}</h3>
          <ul className="list choices">
            {choices.map(({ s, p, good }) => (
              <li key={s.id}>
                <button className={good ? 'good' : ''} onClick={() => open({ kind: 'preview', title: `${say('Send', 'पाठवा', 'भेजें')} ${w.name} → ${s.name}`, next: p.after, cta: `${say('Confirm, send to', 'निश्चित करा, पाठवा', 'पुष्टि करें, भेजें')} ${s.name}` })}>
                  <span className="main"><b>{s.name}</b><span className={good ? 'ok' : ''}>{p.late ? say('Gets there too late', 'उशिरा पोहोचेल', 'देर से पहुँचेगा') : p.leavesShort ? `${p.fills ? say('Needed, but leaves', 'गरज आहे, पण', 'ज़रूरी, पर') : say('Not needed, and leaves', 'गरज नाही, आणि', 'ज़रूरी नहीं, और')} ${ops.placeName(state, at)} ${say('short', 'कमी राहील', 'कम होगा')}` : p.fills ? say('Needed there', 'तेथे गरज आहे', 'वहाँ ज़रूरत है') : ops.stopped(state, s.id) ? say('Stopped today', 'आज बंद', 'आज बंद') : say('Not needed there', 'तेथे गरज नाही', 'वहाँ ज़रूरत नहीं')}</span></span>
                  <span className="end">{hour(p.move.arrives)}<em>{ops.rupees(p.move.cost)}</em></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {role !== 'supervisor' && (ops.isLeaving(state, w)
        ? <p className="note">{ops.firstName(state, id)} is leaving. They come off the list once Saturday's wages are paid.</p>
        : <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => (sure ? act(ops.withLeft(state, id)) : setSure(true))}>{sure ? `Tap again: today is ${ops.firstName(state, id)}'s last day` : 'Has left the company'}</button>)}
    </>
  )
}

export function Came({ worker, kind }: { worker: Worker; kind: Site['kind'] }) {
  const r = ops.record(worker), like = worker.past?.filter((p) => p.kind === kind).length
  if (!r) return <span className="came">No attendance history</span>
  return <span className="came"><b>{r.pct}%</b> attendance{like ? ` · ${like} similar ${like === 1 ? 'job' : 'jobs'}` : ''}</span>
}


function PastWork({ worker }: { worker: Worker }) {
  const r = ops.record(worker), past = worker.past ?? []
  if (!r) return <p className="note soft">{say("No attendance recorded on previous projects.", "आधीच्या कामांची हजेरी नाही.", "पिछले कामों की हाज़िरी दर्ज नहीं।")}</p>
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
            <span className="main"><b>{p.name}</b>{monthYear(p.from)} {say('to', 'ते', 'से')} {monthYear(p.to)}</span>
            <span className="end"><b>{Math.round((p.came / p.days) * 100)}%</b>{p.came} of {p.days}</span>
          </li>
        ))}
      </ul>
      <p>{say("Only working days on completed projects count.", "फक्त पूर्ण झालेल्या कामांचे दिवस मोजले आहेत.", "सिर्फ़ पूरे हुए कामों के दिन गिने गए हैं।")}</p>
    </details>
  )
}

export function Who() {
  const { state, open } = useApp()
  const sites = useSites()
  return (
    <>
      <h2>{say("Take attendance", "हजेरी घ्या", "हाज़िरी लें")}</h2>
      <SayAttendance heard={(h) => open({ kind: 'attendance', site: h.site, heard: h })} />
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

export function Attendance({ site, from }: { site: SiteId; from?: Heard }) {
  const { state, open } = useApp()
  const crew = ops.everyone(state).filter((w) => ops.whereIs(state, w) === site)
  const [marks, setMarks] = useState<Record<number, boolean>>(() => ({ ...Object.fromEntries(crew.map((w) => [w.id, ops.isIn(state, w)])), ...from?.marks }))
  const [last, setLast] = useState(from)
  /** What was said about this site goes on the ticks here. Naming another site opens that one. */
  const heard = (h: Heard) => {
    if (h.site !== site) return open({ kind: 'attendance', site: h.site, heard: h })
    setLast(h); setMarks((m) => ({ ...m, ...h.marks }))
  }
  const here = crew.filter((w) => marks[w.id]).length
  return (
    <>
      <h2>{ops.site(state, site).name} attendance</h2>
      <SayAttendance site={site} heard={heard} />
      {last && (
        <div role="status">
          {last.words && <p className="scannote">{say('Heard', 'ऐकले', 'सुना')}: “{last.words}”</p>}
          <p className="scannote"><b>{here === crew.length ? say('Everyone is ticked in.', 'सर्व हजर आहेत.', 'सब हाज़िर हैं।') : `${say('Not here', 'गैरहजर', 'गैरहाज़िर')}: ${crew.filter((w) => !marks[w.id]).map((w) => w.name).join(', ')}`}</b></p>
          {last.notes.map((n, i) => <p className="scannote bad" key={i}>{noteText(n)}</p>)}
          <p className="scannote">{say('Check the names below, then press Send.', 'खालील नावे तपासा आणि पाठवा दाबा.', 'नीचे नाम जाँचें, फिर भेजें दबाएँ।')}</p>
        </div>
      )}
      <p className="soft">{say("Tap anyone who is not here.", "जे आले नाहीत त्यांच्यावर दाबा.", "जो नहीं आए उन पर दबाएँ।")}</p>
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

const noteText = ({ kind, name }: Heard['notes'][number]) =>
  kind === 'which' ? say(`More than one worker could be “${name}”. Tap the right one.`, `“${name}” नावाचे एकापेक्षा जास्त कामगार आहेत. योग्य नावावर दाबा.`, `“${name}” नाम के एक से ज़्यादा मज़दूर हैं। सही नाम पर दबाएँ।`)
    : kind === 'half' ? say(`${name}: set the half day on their own page.`, `${name}: अर्धा दिवस त्यांच्या पानावर लावा.`, `${name}: आधा दिन उनके पेज पर लगाएँ।`)
      : say(`No “${name}” found at this site.`, `या साइटवर “${name}” सापडले नाहीत.`, `इस साइट पर “${name}” नहीं मिले।`)

/** Stays open after each person, so a whole team goes in one after another. */
export function Hire({ site, trade: wanted }: { site?: SiteId; trade?: Trade }) {
  const { state, open, act } = useApp()
  const [added, setAdded] = useState<string[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [place, setPlace] = useState<PlaceId>(() => site ?? ops.working(state)[0]?.id ?? 'camp')
  // Start on a trade the site is short of, so a new hand isn't saved as a helper by mistake.
  const gaps = place === 'camp' ? [] : TRADES.filter((t) => ops.cell(state, place, t).short > 0)
  const [picked, setTrade] = useState<Trade | null>(wanted ?? null)
  const trade = picked ?? gaps[0] ?? 'helper'
  const number = cleanPhone(phone), badPhone = !!phone.trim() && !number
  const ok = name.trim().length > 1 && !badPhone, rate = ops.rupees(ops.ratesOf(state)[trade])
  const box = useRef<HTMLInputElement>(null)
  const add = () => {
    if (!ok) return
    act(ops.withHire(state, name.trim(), trade, place, number), true)
    setAdded([...added, name.trim()])
    setName('')
    setPhone('')
    box.current?.focus()
  }
  return (
    <>
      <h2>{say("Add a worker", "कामगार जोडा", "मज़दूर जोड़ें")}</h2>
      <label className="field"><span>{say("Name", "नाव", "नाम")}</span><input id="hire-name" maxLength={60} ref={box} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } }} autoComplete="off" /></label>
      <label className="field"><span>{say('Phone number, if they have one', 'फोन नंबर (असल्यास)', 'फ़ोन नंबर (हो तो)')}</span><input id="hire-phone" type="tel" inputMode="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></label>
      <TradePick value={trade} set={setTrade} />
      {gaps.length > 0 && <p className="note">{ops.placeName(state, place)} is short of {ops.listOf(gaps.map((t) => ops.count(ops.cell(state, place as SiteId, t).short, t)))}.</p>}
      <Pick label={say("Starts at", "कुठे सुरू", "कहाँ से शुरू")} value={place} set={setPlace} options={[...ops.working(state).map((s) => [s.id, s.name] as [PlaceId, string]), ['camp', say("Labour camp", "कामगार कॅम्प", "मज़दूर कैंप")]]} />
      <button className="btn go addone" disabled={!ok} onClick={add}>{ok ? say(`Add ${name.trim()}, ${rate} a day`, `${name.trim()} जोडा, दिवसाला ${rate}`, `${name.trim()} जोड़ें, ${rate} रोज़`) : badPhone ? say("Check the phone number", "फोन नंबर तपासा", "फ़ोन नंबर जाँचें") : say("Enter a name first", "आधी नाव लिहा", "पहले नाम लिखें")}</button>
      {added.length > 0 && <p className="note" role="status"><b>{added.length === 1 ? '1 worker added' : `${added.length} workers added`}:</b> {added.join(', ')}. Type the next name, or close this when you're done.</p>}
      <button className="textbtn lone" onClick={() => open({ kind: 'rates' })}>{cap(TRADE_NAME[trade][1])} get {rate} a day. Change</button>
    </>
  )
}

/** Money given before Saturday. It comes out of the wages due, and anything left over is carried on. */
function Advance({ id }: { id: number }) {
  const { state, act } = useApp()
  const w = ops.person(state, id)
  const [open, setOpen] = useState(false), [amount, setAmount] = useState(0)
  return (
    <>
      {!!w.advance && <p className="note">{say(`Advance not yet taken out of wages: ${ops.rupees(w.advance)}`, `मजुरीतून न वळती केलेली उचल: ${ops.rupees(w.advance)}`, `मज़दूरी से न कटा एडवांस: ${ops.rupees(w.advance)}`)}</p>}
      {open ? (
        <>
          <Digits id="advance" label={say('Advance amount (₹)', 'उचल रक्कम (₹)', 'एडवांस रकम (₹)')} value={amount} set={setAmount} most={6} />
          <button className="btn go" disabled={!amount} onClick={() => { act(ops.withAdvance(state, id, amount)) }}>{say('Record the advance', 'उचल नोंदवा', 'एडवांस दर्ज करें')}{amount ? ` ${ops.rupees(amount)}` : ''}</button>
        </>
      ) : <button className="textbtn" onClick={() => setOpen(true)}>{say('Give an advance', 'उचल द्या', 'एडवांस दें')}</button>}
    </>
  )
}
