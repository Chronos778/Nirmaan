// Forms for site creation, stock deliveries/usage, work stoppages, progress updates, and dates.
import { say } from '../words'
import { Suppliers } from './book'
import { useState } from 'react'
import { ITEM_NAME, ITEM_UNIT, KIND_NAME, STOPS, STOP_REASONS, TODAY, TRADES, TRADE_NAME, type Item, type Site, type SiteId, type Trade } from '../data'
import { calendar } from '../events'
import { addDays, longDate, shortDate } from '../dates'
import * as ops from '../ops'
import { lastDate } from '../settle'
import { SpotPick } from '../SiteMap'
import { nearLine, nearestStation, readSpot } from '../spot'
import { Bars, cap, Confirm, Pick, SitePick, Stepper, TradePick, useApp, useSites } from '../shared'
import { Digits } from './helpers'
import { StockFix, Stopped } from './site'

export function Need({ site: first }: { site?: SiteId }) {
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

export function Late() {
  const { state } = useApp()
  const [item, setItem] = useState<Item>('cement')
  const [site, setSite] = useState<SiteId>('')
  const sites = useSites().filter((s) => ops.stockAt(state, s.id, item)).map((s) => s.id)
  const at = sites.includes(site) ? site : sites[0]
  return (
    <>
      <h2>Delivery date</h2>
      <Pick label="Material" value={item} set={setItem} options={ops.items(state).map((i) => [i, ITEM_NAME[i]])} />
      {at ? <><SitePick value={at} set={setSite} sites={sites} /><TruckDay key={at + item} site={at} item={item} /></> : <NoStock item={item} />}
    </>
  )
}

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
export const NoStock = ({ item }: { item: Item }) => <p className="note">No {ITEM_NAME[item].toLowerCase()} at any site yet. Record it with Material arrived first.</p>


export function Buy({ site: firstSite, item: firstItem }: { site?: SiteId; item?: Item }) {
  const { state, open, role } = useApp()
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
      <h2>Material arrived</h2>
      <Pick label="Material" value={item} set={(i: Item) => { setItem(i); setUse(null) }} options={ops.items(state).map((i) => [i, ITEM_NAME[i]])} />
      {role !== 'supervisor' && <button className="textbtn" onClick={() => open({ kind: 'material' })}>{say('Something else? Add a material', 'दुसरे काही? साहित्य जोडा', 'कुछ और? सामान जोड़ें')}</button>}
      <SitePick value={at} set={setSite} />
      <Digits id="buy-count" label={`How many ${ITEM_UNIT[item][1]}`} value={n} set={setN} most={6} />
      <Digits id="buy-paid" label="Paid today in rupees, if anything" value={paid} set={setPaid} />
      {!known && n > 0 && (
        <section className="part steppers">
          <p className="soft">First {ITEM_NAME[item].toLowerCase()} at {ops.site(state, at).name}. A rough guess is fine. It is used to warn you before it runs out.</p>
          <Stepper label="Used a day" value={perDay} set={setUse} min={1} max={5000} step={item === 'cement' ? 1 : 10} />
          <Stepper label="Next truck" value={truck} show={ops.dateLabel(ops.calendarDays(truck))} set={setTruck} min={1} max={24} />
        </section>
      )}
      <Confirm next={n ? ops.withBought(state, at, item, n, paid, known ? undefined : { perDay, days: truck }) : null}>{n ? `Add ${ops.qty(n, item)} to ${ops.site(state, at).name}` : 'Enter how many first'}</Confirm>
    </>
  )
}


export function Stop({ site: first }: { site?: SiteId }) {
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

/** What a site is working on today, as shown on every screen. */
export function Work({ site }: { site: SiteId }) {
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


export function Start() {
  const { state } = useApp()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<Site['kind']>('flats')
  const [where, setWhere] = useState('')
  const [budget, setBudget] = useState(0)
  const [finish, setFinish] = useState(addDays(TODAY, 182))
  const [need, setNeed] = useState(() => Object.fromEntries(TRADES.map((t) => [t, 0])) as Record<Trade, number>)
  const [use, setUse] = useState<Record<Item, number>>({})
  const [truck, setTruck] = useState(2)
  const title = name.trim() && cap(name.trim())
  const used = ops.items(state).filter((i) => use[i])
  const { spot, problem } = readSpot(where)
  // Kept for the drawn line map of the sample coast. Anywhere else, the pin is what counts.
  const stop = spot && nearLine(spot) ? nearestStation(spot) : 'Virar'
  const missing = title.length < 2 ? 'Enter a name first' : ops.sites(state).some((s) => s.name.toLowerCase() === title.toLowerCase()) ? 'That name is already used'
    : problem ? 'Check the location first' : !spot ? 'Search or tap the map for its location' : !budget ? 'Enter the budget first' : !(finish > TODAY && finish <= lastDate()) ? 'Pick a later handover date' : null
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
      </div>
      <SpotPick sign={<span className="plate">{title || 'New site'}</span>} text={where} set={setWhere} />
      <Digits big id="site-budget" label="Budget in rupees" value={budget} set={setBudget} />
      <label className="field"><span>Handover date</span><input id="site-finish" type="date" min={addDays(TODAY, 1)} max={lastDate()} value={finish} onChange={(e) => setFinish(e.target.value)} /></label>
      <section className="part steppers">
        <h3>People needed today</h3>
        {TRADES.map((t) => <Stepper key={t} label={cap(TRADE_NAME[t][1])} value={need[t]} set={(n) => setNeed({ ...need, [t]: n })} min={0} max={50} />)}
      </section>
      <section className="part steppers">
        <h3>Material used a day</h3>
        {ops.items(state).map((i) => <Stepper key={i} label={i === 'blocks' ? ITEM_NAME[i] : `${ITEM_NAME[i]}, ${ITEM_UNIT[i][1]}`} value={use[i] ?? 0} set={(n) => setUse({ ...use, [i]: n })} min={0} max={5000} step={i === 'cement' ? 5 : 50} />)}
        {used.length > 0 && <Stepper label="First truck" value={truck} show={ops.dateLabel(ops.calendarDays(truck))} set={setTruck} min={1} max={12} />}
      </section>
      <Confirm next={next}>{missing ?? `Start ${title}`}</Confirm>
    </>
  )
}

export function Progress({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(state, site)
  const p = ops.project(state, site)
  const [done, setDone] = useState(p.done)
  return (
    <>
      <h2>{s.name} progress</h2>
      <div className="soft"><Bars done={done} spent={p.spentPct} amount={p.spent} /></div>
      <Stepper label="Built" value={done} set={setDone} min={0} max={100} unit="%" />
      <p className="soft">Planned by now: {s.planned}%.</p>
      <Handover site={site} preview={done !== p.done ? ops.withProgress(state, site, done) : state} />
      <Confirm next={done !== p.done ? ops.withProgress(state, site, done) : null}>{done !== p.done ? `Save ${done}% built` : 'No change yet'}</Confirm>
    </>
  )
}

export function StockSheet({ site, item }: { site: SiteId; item: Item }) {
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
      <Suppliers item={item} message={`Please send ${k.short ? ops.qty(k.short, item) + ' of ' : ''}${ITEM_NAME[item].toLowerCase()} to ${ops.site(state, site).name}.`} />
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


export function Handover({ site, preview }: { site: SiteId; preview?: ops.State }) {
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

export function AddDate({ date: first }: { date?: string }) {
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
