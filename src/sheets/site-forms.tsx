// Forms for site creation, stock deliveries/usage, work stoppages, progress updates, and dates.
import { Suppliers } from './book'
import { useState } from 'react'
import { ITEM_NAME, ITEM_UNIT, KIND_NAME, STOPS, STOP_REASONS, TODAY, TRADES, type Item, type Site, type SiteId, type Trade } from '../domain/data'
import { calendar } from '../domain/events'
import { addDays } from '../domain/dates'
import { useLang } from '../services/i18n'
import * as ops from '../domain/ops'
import { lastDate } from '../domain/settle'
import { SpotPick } from '../maps/SiteMap'
import { nearLine, nearestStation, readSpot } from '../maps/spot'
import { Bars, cap, Confirm, Pick, SitePick, Stepper, TradePick, useApp, useSites } from '../app/shared'
import { amountOf, itemWord, longDate, say, shortDate, tradeWord } from '../services/words'
import { Digits } from './helpers'
import { StockFix, Stopped } from './site'

const unitWord = (item: Item) => item === 'cement' ? say('bags', 'पोती', 'बोरी') : item === 'steel' ? say('kg', 'किलो', 'किलो') : item === 'blocks' ? say('blocks', 'ब्लॉक', 'ब्लॉक') : ITEM_UNIT[item][1]

const stopReasonLabel = (r: string) => ({
  Rain: say('Rain', 'पाऊस', 'बारिश'),
  Accident: say('Accident', 'अपघात', 'दुर्घटना'),
  'No power': say('No power', 'वीज नाही', 'बिजली नहीं'),
  Inspection: say('Inspection', 'तपासणी', 'जांच'),
  Other: say('Other', 'इतर', 'अन्य'),
}[r] ?? r)

export function Need({ site: first }: { site?: SiteId }) {
  useLang()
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
      <h2>{say('People needed today', 'आज लागणारे कामगार', 'आज कितने मज़दूर चाहिए')}</h2>
      <SitePick value={site} set={setSite} />
      <TradePick value={trade} set={setTrade} />
      <Stepper label={say(`${cap(tradeWord(trade, true))} needed`, `${tradeWord(trade, true)} लागतील`, `${tradeWord(trade, true)} चाहिए`)} value={need + change} set={(n) => setMore(n - need)} min={0} max={60} />
      <p className="soft">{say(`Planned: ${need}. There now: ${ops.cell(state, site, trade).crew.length}.`, `नियोजित: ${need}. सध्या हजर: ${ops.cell(state, site, trade).crew.length}.`, `योजना: ${need}. अभी मौजूद: ${ops.cell(state, site, trade).crew.length}.`)}</p>
      {ops.stopped(state, site)
        ? <p className="note bad">{say(`${ops.site(state, site).name} is stopped today, so it needs nobody until work starts again.`, `${ops.site(state, site).name} आज बंद आहे, काम सुरू होईपर्यंत कामगार नकोत.`, `${ops.site(state, site).name} आज बंद है, काम शुरू होने तक मज़दूर नहीं चाहिए।`)}</p>
        : <Confirm next={next}>{next ? say(`Save, ${ops.site(state, site).name} needs ${need + change}`, `जतन करा, ${ops.site(state, site).name} साठी ${need + change}`, `सेव करें, ${ops.site(state, site).name} को ${need + change} चाहिए`) : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>}
    </>
  )
}

export function Late() {
  useLang()
  const { state } = useApp()
  const [item, setItem] = useState<Item>('cement')
  const [site, setSite] = useState<SiteId>('')
  const sites = useSites().filter((s) => ops.stockAt(state, s.id, item)).map((s) => s.id)
  const at = sites.includes(site) ? site : sites[0]
  return (
    <>
      <h2>{say('Delivery date', 'डिलिव्हरी तारीख', 'डिलीवरी तारीख')}</h2>
      <Pick label={say('Material', 'साहित्य', 'सामान')} value={item} set={setItem} options={ops.items(state).map((i) => [i, itemWord(i)])} />
      {at ? <><SitePick value={at} set={setSite} sites={sites} /><TruckDay key={at + item} site={at} item={item} /></> : <NoStock item={item} />}
    </>
  )
}

function TruckDay({ site, item }: { site: SiteId; item: Item }) {
  useLang()
  const { state } = useApp()
  const k = ops.stockAt(state, site, item)!
  const [move, setMove] = useState(1)
  const day = Math.max(1, k.days + move), change = day - k.days
  const label = (n: number) => ops.dateLabel(ops.calendarDays(n))
  return (
    <>
      <Stepper label={say('Truck comes', 'गाडी येणार', 'गाड़ी आएगी')} value={day} show={label(day)} set={(n) => setMove(n - k.days)} min={1} max={k.days + 6} />
      <p className="soft">{say(`It was due ${label(k.days)}.`, `आधीची तारीख: ${label(k.days)}.`, `पहले की तारीख: ${label(k.days)}.`)}</p>
      <Confirm next={change ? ops.withDelay(state, site, item, change) : null}>{change ? say(`Save, now due ${label(day)}`, `जतन करा, नवी तारीख ${label(day)}`, `सेव करें, नई तारीख ${label(day)}`) : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>
    </>
  )
}
export const NoStock = ({ item }: { item: Item }) => <p className="note">{say(`No ${itemWord(item).toLowerCase()} at any site yet. Record it with Material arrived first.`, `कोणत्याही साईटवर ${itemWord(item)} नाही. आधी 'साहित्य आले' नोंदवा.`, `किसी भी साइट पर ${itemWord(item)} नहीं है। पहले 'सामान आया' दर्ज करें।`)}</p>

export function Buy({ site: firstSite, item: firstItem }: { site?: SiteId; item?: Item }) {
  useLang()
  const { state, open } = useApp()
  const [item, setItem] = useState<Item>(firstItem ?? 'cement')
  const [site, setSite] = useState<SiteId>(firstSite ?? '')
  const [n, setN] = useState(0)
  const [paid, setPaid] = useState(0)
  const [use, setUse] = useState<number | null>(null)
  const [truck, setTruck] = useState(ops.TRUCK_EVERY)
  const sites = useSites()
  // Start at a site that already keeps this material, if nobody chose one.
  const at = site || (sites.find((s) => ops.stockAt(state, s.id, item)) ?? sites[0]).id
  const known = !!ops.stockAt(state, at, item)
  const perDay = use ?? ops.guessUse(n)
  return (
    <>
      <h2>{say('Material arrived', 'साहित्य आले', 'सामान आया')}</h2>
      {/* "+ Other" sits with the materials, so a new one is found where it is missed. */}
      <Pick label={say('Material', 'साहित्य', 'सामान')} value={item} set={(i: Item) => { if (i === '+') return open({ kind: 'material' }); setItem(i); setUse(null) }}
        options={[...ops.items(state).map((i) => [i, itemWord(i)] as [Item, string]), ['+', say('+ Other', '+ इतर', '+ अन्य')] as [Item, string]]} />
      <SitePick value={at} set={setSite} />
      <Digits id="buy-count" label={say(`How many ${ITEM_UNIT[item][1]}`, `किती ${unitWord(item)}`, `कितने ${unitWord(item)}`)} value={n} set={setN} most={6} />
      <Digits id="buy-paid" label={say('Paid today in rupees, if anything', 'आज दिलेली रक्कम (असल्यास)', 'आज दी गई राशि (यदि हो)')} value={paid} set={setPaid} />
      {!known && n > 0 && (
        <section className="part steppers">
          <p className="soft">{say(`First ${itemWord(item).toLowerCase()} at ${ops.site(state, at).name}. A rough guess is fine. It is used to warn you before it runs out.`, `${ops.site(state, at).name} वर पहिले ${itemWord(item)}. अंदाजे आकडा पुरेसा आहे.`, `${ops.site(state, at).name} पर पहला ${itemWord(item)}. अनुमान ठीक है।`)}</p>
          <Stepper label={say('Used a day', 'रोजचा वापर', 'रोज़ की खपत')} value={perDay} set={setUse} min={1} max={5000} step={item === 'cement' ? 1 : 10} />
          <Stepper label={say('Next truck', 'पुढची गाडी', 'अगली गाड़ी')} value={truck} show={ops.dateLabel(ops.calendarDays(truck))} set={setTruck} min={1} max={24} />
        </section>
      )}
      <Confirm next={n ? ops.withBought(state, at, item, n, paid, known ? undefined : { perDay, days: truck }) : null}>{n ? say(`Add ${amountOf(n, item)} to ${ops.site(state, at).name}`, `${ops.site(state, at).name} मध्ये ${amountOf(n, item)} जोडा`, `${ops.site(state, at).name} में ${amountOf(n, item)} जोड़ें`) : say('Enter how many first', 'आधी संख्या भरा', 'पहले मात्रा भरें')}</Confirm>
      <Suppliers item={item} message={`Please send ${itemWord(item).toLowerCase()} to ${ops.site(state, at).name}.`} />
    </>
  )
}

export function Stop({ site: first }: { site?: SiteId }) {
  useLang()
  const { state } = useApp()
  const sites = useSites()
  const [site, setSite] = useState<SiteId>(first ?? sites[0].id)
  const [why, setWhy] = useState<string>('Rain')
  const [days, setDays] = useState(1)
  const now = ops.stopped(state, site)
  const same = now?.why === why && now.days === days
  return (
    <>
      <h2>{say('Work stopped', 'काम बंद', 'काम बंद')}</h2>
      <SitePick value={site} set={setSite} />
      <Stopped site={site} />
      <Pick label={say('Why', 'कारण', 'कारण')} value={why} set={setWhy} options={STOP_REASONS.map((r) => [r as string, stopReasonLabel(r as string)])} />
      <Stepper label={say('Working days stopped', 'किती दिवस बंद', 'कितने दिन बंद')} value={days} set={setDays} min={1} max={24} />
      <p className="soft">{say(`Work starts again ${ops.dateLabel(ops.calendarDays(days))}. Sundays don't count.`, `काम पुन्हा सुरू: ${ops.dateLabel(ops.calendarDays(days))}. रविवार धरलेला नाही.`, `काम फिर शुरू: ${ops.dateLabel(ops.calendarDays(days))}. रविवार शामिल नहीं।`)}</p>
      <Confirm next={same ? null : ops.withStop(state, site, why, days)}>{same ? say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं') : now ? say('Save the change', 'बदल जतन करा', 'बदलाव सेव करें') : say(`Stop work at ${ops.site(state, site).name}`, `${ops.site(state, site).name} चे काम थांबवा`, `${ops.site(state, site).name} का काम रोकें`)}</Confirm>
    </>
  )
}

/** What a site is working on today, as shown on every screen. */
export function Work({ site }: { site: SiteId }) {
  useLang()
  const { state } = useApp()
  const s = ops.site(state, site)
  const [text, setText] = useState(s.today)
  const what = text.trim()
  return (
    <>
      <h2>{say(`Work at ${s.name}`, `${s.name} येथील काम`, `${s.name} पर काम`)}</h2>
      <label className="field"><span>{say('What is being done today?', 'आज काय काम सुरू आहे?', 'आज क्या काम हो रहा है?')}</span><input id="work-text" value={text} maxLength={60} placeholder={say('Slab pour at 2 pm', 'दुपारी 2 ला स्लॅब', 'दोपहर 2 बजे स्लैब')} onChange={(e) => setText(e.target.value)} autoComplete="off" /></label>
      <Confirm quiet next={what.length > 1 && what !== s.today ? ops.withWork(state, site, what) : null}>{what.length < 2 ? say('Say what it is first', 'आधी काम लिहा', 'पहले काम लिखें') : what === s.today ? say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं') : say('Save', 'जतन करा', 'सेव करें')}</Confirm>
    </>
  )
}

/** `draft` is what was already said to the voice assistant. The place is still picked on the map. */
export function Start({ name: asked, draft }: { name?: string; draft?: { name?: string; kind?: Site['kind']; budget?: number; finish?: string } }) {
  useLang()
  const { state, back } = useApp()
  const [name, setName] = useState(asked?.slice(0, 24) ?? draft?.name ?? '')
  const [kind, setKind] = useState<Site['kind']>(draft?.kind ?? 'flats')
  const [where, setWhere] = useState('')
  const [budget, setBudget] = useState(draft?.budget ?? 0)
  const [finish, setFinish] = useState(draft?.finish ?? addDays(TODAY, 182))
  const [need, setNeed] = useState(() => Object.fromEntries(TRADES.map((t) => [t, 0])) as Record<Trade, number>)
  const [use, setUse] = useState<Record<Item, number>>({})
  const [truck, setTruck] = useState(2)
  const title = name.trim() && cap(name.trim())
  const used = ops.items(state).filter((i) => use[i])
  const { spot, problem } = readSpot(where)
  // Kept for the drawn line map of the sample coast. Anywhere else, the pin is what counts.
  const stop = spot && nearLine(spot) ? nearestStation(spot) : 'Virar'
  const missing = title.length < 2 ? say('Enter a name first', 'आधी नाव भरा', 'पहले नाम भरें') : ops.sites(state).some((s) => s.name.toLowerCase() === title.toLowerCase()) ? say('That name is already used', 'हे नाव आधीच आहे', 'यह नाम पहले से है')
    : problem ? say('Check the location first', 'आधी ठिकाण तपासा', 'पहले लोकेशन जांचें') : !spot ? say('Search or tap the map for its location', 'ठिकाण शोधा किंवा नकाशावर टॅप करा', 'लोकेशन खोजें या नक्शे पर टैप करें') : !budget ? say('Enter the budget first', 'आधी बजेट भरा', 'पहले बजट भरें') : !(finish > TODAY && finish <= lastDate()) ? say('Pick a later handover date', 'पुढची तारीख निवडा', 'आगे की तारीख चुनें') : null
  const next = missing ? null : ops.withSite(state, {
    name: title, kind, project: KIND_NAME[kind], stop, spot, railMin: STOPS.find(([n]) => n === stop)![1], need, budget, finish,
    stock: Object.fromEntries(used.map((i) => [i, { have: 0, perDay: use[i], days: truck }])),
  })
  return (
    <>
      <h2>{say('New site', 'नवीन साईट', 'नई साइट')}</h2>
      <label className="field"><span>{say('Name', 'नाव', 'नाम')}</span><input id="site-name" value={name} maxLength={24} placeholder={say('Umroli flats', 'उमरोळी फ्लॅट्स', 'उमरोली फ्लैट्स')} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <div className="sitefields">
        <label className="field"><span>{say('Building type', 'बांधकामाचा प्रकार', 'इमारत का प्रकार')}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as Site['kind'])}>
            {Object.entries(KIND_NAME).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </label>
      </div>
      <SpotPick sign={<span className="plate">{title || say('New site', 'नवीन साईट', 'नई साइट')}</span>} text={where} set={setWhere} />
      <Digits big id="site-budget" label={say('Budget in rupees', 'बजेट (रुपये)', 'बजट (रुपये)')} value={budget} set={setBudget} />
      <label className="field"><span>{say('Handover date', 'ताबा तारीख', 'सौंपने की तारीख')}</span><input id="site-finish" type="date" min={addDays(TODAY, 1)} max={lastDate()} value={finish} onChange={(e) => setFinish(e.target.value)} /></label>
      <section className="part steppers">
        <h3>{say('People needed today', 'आज लागणारे कामगार', 'आज कितने मज़दूर चाहिए')}</h3>
        {TRADES.map((t) => <Stepper key={t} label={cap(tradeWord(t, true))} value={need[t]} set={(n) => setNeed({ ...need, [t]: n })} min={0} max={50} />)}
      </section>
      <section className="part steppers">
        <h3>{say('Material used a day', 'रोज लागणारे साहित्य', 'रोज़ लगने वाला सामान')}</h3>
        {ops.items(state).map((i) => <Stepper key={i} label={i === 'blocks' ? itemWord(i) : `${itemWord(i)}, ${i === 'cement' ? say('bags', 'पोती', 'बोरी') : i === 'steel' ? say('kg', 'किलो', 'किलो') : ITEM_UNIT[i][1]}`} value={use[i] ?? 0} set={(n) => setUse({ ...use, [i]: n })} min={0} max={5000} step={i === 'cement' ? 5 : 50} />)}
        {used.length > 0 && <Stepper label={say('First truck', 'पहिली गाडी', 'पहली गाड़ी')} value={truck} show={ops.dateLabel(ops.calendarDays(truck))} set={setTruck} min={1} max={12} />}
      </section>
      {/* Asked for from a file being imported: go back to it once the site exists. */}
      <Confirm next={next} then={asked ? back ?? undefined : undefined}>{missing ?? say(`Start ${title}`, `${title} सुरू करा`, `${title} शुरू करें`)}</Confirm>
    </>
  )
}

export function Progress({ site }: { site: SiteId }) {
  useLang()
  const { state } = useApp()
  const s = ops.site(state, site)
  const p = ops.project(state, site)
  const [done, setDone] = useState(p.done)
  return (
    <>
      <h2>{say(`${s.name} progress`, `${s.name} प्रगती`, `${s.name} प्रगति`)}</h2>
      <div className="soft"><Bars done={done} spent={p.spentPct} amount={p.spent} /></div>
      <Stepper label={say('Built', 'पूर्ण', 'पूरा')} value={done} set={setDone} min={0} max={100} unit="%" />
      <p className="soft">{say(`Planned by now: ${s.planned}%.`, `आत्तापर्यंत नियोजित: ${s.planned}%.`, `अभी तक तय: ${s.planned}%.`)}</p>
      <Handover site={site} preview={done !== p.done ? ops.withProgress(state, site, done) : state} />
      <HandoverAction site={site} from={done !== p.done ? ops.withProgress(state, site, done) : state} />
      <Confirm next={done !== p.done ? ops.withProgress(state, site, done) : null}>{done !== p.done ? say(`Save ${done}% built`, `${done}% पूर्ण जतन करा`, `${done}% पूरा सेव करें`) : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>
    </>
  )
}

export function StockSheet({ site, item }: { site: SiteId; item: Item }) {
  useLang()
  const { state, open } = useApp()
  const k = ops.stockAt(state, site, item)!
  const [mode, setMode] = useState<'use' | 'late'>('use')
  const step = item === 'cement' ? 5 : 50
  const [used, setUsed] = useState(k.today)
  return (
    <>
      <h2>{say(`${itemWord(item)} at ${ops.site(state, site).name}`, `${ops.site(state, site).name} येथे ${itemWord(item)}`, `${ops.site(state, site).name} पर ${itemWord(item)}`)}</h2>
      <dl className="trio">
        <div><dt>{say('In store', 'शिल्लक', 'बचा हुआ')}</dt><dd>{k.have.toLocaleString('en-IN')} <small>{unitWord(item)}</small></dd></div>
        <div><dt>{say('Used a day', 'रोजचा वापर', 'रोज़ की खपत')}</dt><dd>{k.perDay.toLocaleString('en-IN')}</dd></div>
        <div><dt>{say('Next truck', 'पुढची गाडी', 'अगली गाड़ी')}</dt><dd>{cap(k.truck).slice(0, 3)}</dd></div>
      </dl>
      {k.short > 0 && <StockFix site={site} item={item} />}
      <Suppliers item={item} message={`Please send ${k.short ? ops.qty(k.short, item) + ' of ' : ''}${ITEM_NAME[item].toLowerCase()} to ${ops.site(state, site).name}.`} />
      <Pick label={say('Record', 'नोंदवा', 'दर्ज करें')} value={mode} set={setMode} options={[['use', say("Today's use", 'आजचा वापर', 'आज की खपत')], ['late', say('Truck date', 'गाडीची तारीख', 'गाड़ी की तारीख')]]} />
      {mode === 'use' ? (
        <>
          <Stepper label={say('Used today', 'आज वापरले', 'आज लगा')} value={used} set={setUsed} min={0} max={k.have} step={step} />
          <Confirm next={used !== k.today ? ops.withUse(state, site, item, used) : null}>{used !== k.today ? say(`Save ${amountOf(used, item)} used`, `${amountOf(used, item)} वापर जतन करा`, `${amountOf(used, item)} खपत सेव करें`) : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>
        </>
      ) : <TruckDay site={site} item={item} />}
      <button className="textbtn lone" onClick={() => open({ kind: 'buy', site, item })}>{say(`Add ${itemWord(item).toLowerCase()} that arrived`, `आलेले ${itemWord(item)} जोडा`, `आया हुआ ${itemWord(item)} जोड़ें`)}</button>
    </>
  )
}

export function Handover({ site, preview }: { site: SiteId; preview?: ops.State }) {
  useLang()
  const { state } = useApp()
  const f = ops.finishDate(preview ?? state, site)
  const slip = (f.late ?? 0) > 0
  return (
    <p className="handline">
      <span>{say('Handover', 'ताबा', 'सौंपना')}<b>{shortDate(f.planned, true)}</b></span>
      <span className={slip ? 'bad' : 'ok'}>{f.finished ? say('Finished', 'पूर्ण', 'पूरा') : f.likely ? <>{slip ? say(`${f.late} days late at this pace`, `या गतीने ${f.late} दिवस उशीर`, `इस गति से ${f.late} दिन देरी`) : say('On time at this pace', 'या गतीने वेळेवर', 'इस गति से समय पर')}<b>{slip ? shortDate(f.likely, true) : ''}</b></> : say('No progress yet', 'अजून प्रगती नाही', 'अभी प्रगति नहीं')}</span>
    </p>
  )
}

/** "Handed over 12 days early", or the offer to hand over once everything is built. */
export function HandoverAction({ site, from }: { site: SiteId; from?: ops.State }) {
  useLang()
  const { state, open, role } = useApp()
  const next = from ?? state, s = ops.site(state, site), f = ops.finishDate(state, site)
  if (s.handedOver) {
    const n = Math.abs(f.late!)
    return (
      <p className="handover-done">
        <b>{say('Handed over', 'ताबा दिला', 'सौंप दिया')} {shortDate(s.handedOver, true)}</b>
        <span className={f.late! > 0 ? 'bad' : 'ok'}>{f.late! < 0 ? say(`${n} days early`, `${n} दिवस लवकर`, `${n} दिन पहले`) : f.late! > 0 ? say(`${n} days late`, `${n} दिवस उशीर`, `${n} दिन देरी से`) : say('On the date', 'ठरलेल्या दिवशी', 'तय तारीख पर')}</span>
        {role !== 'supervisor' && <button className="textbtn" onClick={() => open({ kind: 'preview', title: say(`Reopen ${s.name}`, `${s.name} पुन्हा सुरू करा`, `${s.name} फिर शुरू करें`), next: ops.withReopened(state, site), cta: say('Confirm, reopen', 'निश्चित करा', 'पक्का करें') })}>{say('Reopen', 'पुन्हा सुरू करा', 'फिर खोलें')}</button>}
      </p>
    )
  }
  if (role === 'supervisor' || ops.project(next, site).done < 100) return null
  const early = TODAY < s.finish
  return (
    <button className="btn go" onClick={() => open({ kind: 'preview', title: say(`Hand over ${s.name}`, `${s.name} चा ताबा द्या`, `${s.name} सौंपें`), next: ops.withHandover(state, site), cta: say('Confirm handover', 'ताबा निश्चित करा', 'सौंपना पक्का करें') })}>
      {early ? say('Hand over early', 'लवकर ताबा द्या', 'समय से पहले सौंपें') : say('Hand over', 'ताबा द्या', 'सौंपें')}
      <span>{say('Its people become free to send elsewhere', 'इथले कामगार इतरत्र पाठवता येतील', 'यहाँ के मज़दूर कहीं और भेज सकेंगे')}</span>
    </button>
  )
}

export function AddDate({ date: first }: { date?: string }) {
  useLang()
  const { state, role, me } = useApp()
  const sites = useSites(), office = role !== 'supervisor'
  const [title, setTitle] = useState('')
  const [date, setDate] = useState(first ?? addDays(TODAY, 1))
  const [site, setSite] = useState<SiteId | 'none'>(office ? 'none' : sites[0]?.id ?? 'none')
  const ok = title.trim().length > 1 && /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= TODAY && date <= lastDate()
  const same = calendar(state).filter((e) => e.date === date && (office || (!!e.site && me.sites.includes(e.site) && !e.payment)))
  return (
    <>
      <h2>{say('Add a date', 'तारीख जोडा', 'तारीख जोड़ें')}</h2>
      <label className="field"><span>{say('What is it?', 'कशाबद्दल?', 'क्या है?')}</span><input id="date-title" value={title} maxLength={40} placeholder={say('Client visit', 'ग्राहक भेट', 'क्लाइंट विज़िट')} onChange={(e) => setTitle(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>{say('Date', 'तारीख', 'तारीख')}</span><input id="date-day" type="date" min={TODAY} max={lastDate()} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <Pick label={say('Site', 'साईट', 'साइट')} value={site} set={setSite} options={[...(office ? [['none', say('All sites', 'सर्व साईट', 'सभी साइट')] as [SiteId, string]] : []), ...sites.map((s) => [s.id, s.name] as [SiteId, string])]} />
      {same.length > 0 && <p className="soft sameday">{say('Also that day:', 'त्याच दिवशी:', 'उसी दिन:')} {ops.listOf([...new Set(same.map((e) => e.title))].slice(0, 4))}.</p>}
      <Confirm quiet next={ok ? ops.withEvent(state, date, title.trim(), site === 'none' ? undefined : site) : null}>{ok ? say(`Save for ${longDate(date)}`, `${longDate(date)} साठी जतन करा`, `${longDate(date)} के लिए सेव करें`) : title.trim().length > 1 ? say('Pick a date in the next three years', 'पुढील तीन वर्षांतील तारीख निवडा', 'अगले तीन सालों की तारीख चुनें') : say('Say what it is first', 'आधी काय ते लिहा', 'पहले लिखें क्या है')}</Confirm>
    </>
  )
}
