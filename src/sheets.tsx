import { useState } from 'react'
import {
  CASH, DAY_RATE, EXPENSE_KINDS, ITEMS, ITEM_NAME, ITEM_UNIT, SITES, TRADES, TRADE_NAME,
  type Item, type PlaceId, type SiteId, type Trade,
} from './data'
import { Building } from './Building'
import { Hat } from './Hat'
import { Icon } from './Icon'
import { CashAlert, CashSteps } from './Money'
import * as ops from './ops'
import { TodoSheet } from './Today'
import { cap, Confirm, hour, Pick, Plate, SitePick, Stepper, TradePick, useApp, type Sheet } from './shared'

export function SheetBody({ sheet }: { sheet: Sheet }) {
  switch (sheet.kind) {
    case 'place': return <Place place={sheet.place} />
    case 'person': return <Person key={sheet.id} id={sheet.id} />
    case 'attendance': return <Attendance key={sheet.site} site={sheet.site} />
    case 'who': return <Who />
    case 'stock': return <StockSheet site={sheet.site} item={sheet.item} />
    case 'progress': return <Progress site={sheet.site} />
    case 'expense': return <Expense site={sheet.site} />
    case 'need': return <Need site={sheet.site} />
    case 'late': return <Late />
    case 'payment': return <Payment id={sheet.id} />
    case 'hire': return <Hire />
    case 'todo': return <TodoSheet />
    case 'report': return <Report />
    case 'cash': return <><h2>Cash coming up</h2><CashAlert /><CashSteps /></>
  }
}

// One site

function Place({ place }: { place: PlaceId }) {
  const { state, open } = useApp()
  const s = place === 'camp' ? null : ops.site(place)
  const p = s && ops.project(state, s.id)
  return (
    <>
      <h2 className="where"><Plate site={place} /></h2>
      <p className="work"><strong>{s ? s.today : 'No site today'}</strong>{s ? s.project : 'Waiting at Palghar'}</p>
      {s && <Fixes site={s.id} />}
      {s && (
        <div className="quick">
          <button onClick={() => open({ kind: 'attendance', site: s.id })}><i><Icon name="roll" /></i>Attendance</button>
          <button onClick={() => open({ kind: 'progress', site: s.id })}><i><Icon name="rise" /></i>Progress</button>
          <button onClick={() => open({ kind: 'expense', site: s.id })}><i><Icon name="rupee" /></i>Expense</button>
        </div>
      )}
      {TRADES.map((t) => <CrewRow key={t} place={place} trade={t} />)}
      {s && p ? (
        <>
          <div className="siteprogress">
            <Building kind={s.kind} done={p.done} spent={p.spentPct} />
            <dl>
              <div><dt>Built</dt><dd>{p.done}%</dd></div>
              <div><dt>Planned by now</dt><dd>{s.planned}%</dd></div>
              <div><dt>Spent</dt><dd className={p.spentPct - p.done > 5 ? 'bad' : ''}>{p.spentPct}%</dd></div>
              <div><dt>Wages today</dt><dd>{ops.rupees(ops.wagesAt(state, s.id))}</dd></div>
            </dl>
          </div>
          <ul className="list stocklines">
            {ITEMS.map((i) => {
              const k = ops.stockAt(state, s.id, i)
              return k && (
                <li key={i}><button onClick={() => open({ kind: 'stock', site: s.id, item: i })}>
                  <span className="main"><b>{ITEM_NAME[i]}</b><span className={k.short ? 'bad' : ''}>{k.short ? `Runs out before ${k.truck}` : `Lasts until ${cap(k.truck)}`}</span></span>
                  <span className="end">{ops.qty(k.have, i)}</span>
                </button></li>
              )
            })}
          </ul>
        </>
      ) : <p className="line first"><span>Paid to wait today</span><b>{ops.rupees(ops.wagesAt(state, 'camp'))}</b></p>}
    </>
  )
}

function CrewRow({ place, trade }: { place: PlaceId; trade: Trade }) {
  const { state, open } = useApp()
  const c = ops.cell(state, place, trade)
  if (!c.need && !c.crew.length) return null
  const coming = c.crew.filter((p) => p.move)
  const sure = place === 'camp' || ops.hasReported(state, place)
  return (
    <section className="row">
      <h3>
        {cap(TRADE_NAME[trade][1])} <b className={c.short ? 'bad' : ''}>{c.short ? `${c.crew.length} of ${c.need}` : c.crew.length}</b>
        {place !== 'camp' && c.spare > 0 && <em>{c.spare} spare</em>}
        {coming.length > 0 && <em>{coming.length} due {hour(Math.max(...coming.map((p) => p.move!.arrives)))}</em>}
      </h3>
      <div className="big-hats">
        {c.crew.map((p) => (
          <button key={p.worker.id} onClick={() => open({ kind: 'person', id: p.worker.id })} aria-label={p.worker.name} className={`${p.move ? 'coming' : ''} ${sure ? '' : 'old'}`}>
            <Hat trade={p.as} /><span>{p.worker.name.split(' ')[0]}</span>
          </button>
        ))}
        {Array.from({ length: c.short }, (_, i) => <div key={i}><Hat trade={trade} empty /><span className="bad">Missing</span></div>)}
      </div>
    </section>
  )
}

/** Everything wrong at a site, each with the best way out. */
export function Fixes({ site }: { site: SiteId }) {
  const { state, open } = useApp()
  return (
    <>
      {!ops.hasReported(state, site) && (
        <div className="fix unsure">
          <strong>Attendance not sent</strong>
          <p>This is yesterday's crew. Nobody can be moved until it's marked.</p>
          <button className="btn go" onClick={() => open({ kind: 'attendance', site })}>Mark attendance</button>
        </div>
      )}
      {ops.siteDecisions(state, site).map((d) => (d.kind === 'gap' ? <GapFix key={d.trade} site={site} trade={d.trade} short={d.short} /> : <StockFix key={d.item} site={site} item={d.item} />))}
    </>
  )
}

function StockFix({ site, item }: { site: SiteId; item: Item }) {
  const { state, act } = useApp()
  const k = ops.stockAt(state, site, item)!
  const from = ops.stockSource(state, site, item)
  return (
    <div className="fix">
      <strong>{ITEM_NAME[item]} runs out before {cap(k.truck)}</strong>
      <p>{ops.qty(k.have, item)} left, {ops.qty(k.short, item)} short.</p>
      {from ? (
        <button className="btn go" onClick={() => act(ops.withStock(state, from.id, site, item, k.short))}>
          Send {ops.qty(k.short, item)} from {from.name}<span>One tempo trip, {ops.rupees(1200)}. {from.name} still lasts until its own truck.</span>
        </button>
      ) : <p>No site can spare this much. Ask the supplier to come early.</p>}
    </div>
  )
}

function GapFix({ site, trade, short }: { site: SiteId; trade: Trade; short: number }) {
  const { state, act } = useApp()
  const [others, setOthers] = useState(false)
  const ids = ops.suggest(state, site, trade)
  const plan = ops.withMoves(state, site, trade, ids)
  const people = ops.candidates(state, site, trade, [])
  const best = ids.map((id) => people.find((c) => c.worker.id === id)!)
  return (
    <div className="fix">
      <strong>{ops.count(short, trade)} short</strong>
      <p>{ops.stakes(site, trade).risk}</p>
      {ids.length > 0 ? (
        <button className="btn go" onClick={() => act(plan)}>
          Send {ops.listOf(ids.map((i) => ops.firstName(state, i)))}
          <span>There by {hour(Math.max(...plan.at(-1)!.moves.map((m) => m.arrives)))}, {ops.rupees(ops.actionCost(plan.at(-1)!))}{ids.length < short && `, still ${short - ids.length} short`}</span>
        </button>
      ) : <p>Everyone with this skill is needed where they are.</p>}
      {people.length > 0 && (
        <button className="textbtn else" aria-expanded={others} onClick={() => setOthers(!others)}>{others ? 'Hide the list' : ids.length ? 'Why them, and who else' : 'See who that is'}</button>
      )}
      {others && (
        <>
          {best.length > 0 && <p className="why">{best.map((c) => `${c.worker.name.split(' ')[0]} is ${c.from === 'camp' ? 'free at the camp' : `spare at ${ops.placeName(c.from)}`}${c.secondSkill ? ` and also works as a ${TRADE_NAME[trade][0]}` : ''}.`).join(' ')} The list puts people no site needs first, then their own trade, then the nearest.</p>}
          <ul className="list">
            {people.slice(0, 8).map((c) => (
              <li key={c.worker.id}>
                <button onClick={() => act(ops.withMoves(state, site, trade, [c.worker.id]))}>
                  <Hat trade={c.worker.trade} />
                  <span className="main"><b>{c.worker.name}</b><span className={c.leavesShort ? 'bad' : ''}>{c.leavesShort ? `Leaves ${ops.placeName(c.from)} short` : `Free at ${c.from === 'camp' ? 'the camp' : ops.placeName(c.from)}`}</span></span>
                  <span className="end">{hour(c.move.arrives)}<em>{ops.rupees(c.move.cost)}</em></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

// One person

function Person({ id }: { id: number }) {
  const { state, act } = useApp()
  const w = ops.person(state, id)
  const move = ops.moveFor(state, id)
  const here = ops.isIn(state, w)
  const at = ops.whereIs(state, w)
  const free = ops.canMove(state, w)
  const choices = SITES.filter((s) => s.id !== at).map((s) => ({ s, p: ops.tryMove(state, id, s.id) }))
    .map((c) => ({ ...c, good: c.p.fills && !c.p.late && !c.p.leavesShort }))
    .sort((a, b) => Number(b.good) - Number(a.good) || Number(b.p.fills) - Number(a.p.fills) || a.p.move.arrives - b.p.move.arrives)
  return (
    <>
      <div className="face">
        <Hat trade={w.trade} />
        <h2>{w.name}</h2>
        <p>{cap(TRADE_NAME[w.trade][0])}{w.also && ` and ${TRADE_NAME[w.also][0]}`}, {at === 'camp' ? 'at the labour camp' : ops.site(at).name}</p>
      </div>
      <dl className="trio">
        <div><dt>Day rate</dt><dd>{ops.rupees(DAY_RATE[w.trade])}</dd></div>
        <div><dt>Days this week</dt><dd>{ops.daysWorked(state, w)}</dd></div>
        <div><dt>Due today</dt><dd>{ops.rupees(ops.weekPay(state, w))}</dd></div>
      </dl>
      {move && <p className="note">Sent to {ops.site(move.to).name}, there by {ops.clock(move.arrives)}.</p>}
      {!here && <p className="note bad">Absent today.</p>}
      {here && !move && !free && <p className="note">{ops.placeName(at)} hasn't sent attendance, so {ops.firstName(state, id)} can't be moved yet.</p>}
      {free && (
        <>
          <h3 className="ask">Send to</h3>
          <ul className="list choices">
            {choices.map(({ s, p, good }) => (
              <li key={s.id}>
                <button className={good ? 'good' : ''} onClick={() => act(p.after)}>
                  <span className="main"><b>{s.name}</b><span className={good ? 'ok' : ''}>{p.late ? 'Gets there too late' : p.leavesShort ? `${p.fills ? 'Needed, but leaves' : 'Not needed, and leaves'} ${ops.placeName(at)} short` : p.fills ? 'Needed there' : 'Not needed there'}</span></span>
                  <span className="end">{hour(p.move.arrives)}<em>{ops.rupees(p.move.cost)}</em></span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="textbtn lone" onClick={() => act(ops.withMark(state, id, !here))}>{here ? 'Mark absent today' : 'Mark in today'}</button>
    </>
  )
}

// Attendance

function Who() {
  const { state, open } = useApp()
  return (
    <>
      <h2>Take attendance</h2>
      <ul className="list menu">
        {SITES.map((s) => (
          <li key={s.id}><button onClick={() => open({ kind: 'attendance', site: s.id })}>
            <span className="main"><b>{s.name}</b>
              <span className={ops.hasReported(state, s.id) ? '' : 'bad'}>
                {state.some((a) => a.reported === s.id) ? 'Marked here today' : s.attendance ? `Sent by ${s.attendance.by}, ${s.attendance.at}` : 'Not sent yet'}
              </span>
            </span>
            <Icon name="next" />
          </button></li>
        ))}
      </ul>
    </>
  )
}

function Attendance({ site }: { site: SiteId }) {
  const { state } = useApp()
  const crew = ops.everyone(state).filter((w) => ops.whereIs(state, w) === site)
  const [marks, setMarks] = useState<Record<number, boolean>>(() => Object.fromEntries(crew.map((w) => [w.id, ops.isIn(state, w)])))
  const here = crew.filter((w) => marks[w.id]).length
  return (
    <>
      <h2>{ops.site(site).name} attendance</h2>
      <p className="soft">Tap anyone who is not here.</p>
      {TRADES.map((t) => {
        const list = crew.filter((w) => w.trade === t)
        return list.length > 0 && (
          <section className="row" key={t}>
            <h3>{cap(TRADE_NAME[t][1])} <b>{list.filter((w) => marks[w.id]).length} of {list.length}</b></h3>
            <div className="big-hats">
              {list.map((w) => (
                <button key={w.id} aria-pressed={marks[w.id]} aria-label={`${w.name}, ${marks[w.id] ? 'in' : 'absent'}`} className={marks[w.id] ? '' : 'out'} onClick={() => setMarks((m) => ({ ...m, [w.id]: !m[w.id] }))}>
                  <Hat trade={t} empty={!marks[w.id]} /><span>{w.name.split(' ')[0]}</span>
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
  const { state, open, undo, clear } = useApp()
  const [sure, setSure] = useState(false)
  const rows: [Sheet, string, string][] = [
    [{ kind: 'who' }, "Workers didn't come", 'Mark attendance for a site'],
    [{ kind: 'need' }, 'A site needs more people', 'Or fewer than planned'],
    [{ kind: 'hire' }, 'New worker joined', 'Add them to a site or the camp'],
    [{ kind: 'late' }, 'A delivery is late', 'Cement, steel or blocks'],
    [{ kind: 'payment' }, 'A payment is late', 'From a client or to a supplier'],
    [{ kind: 'expense' }, 'Money was spent', 'Transport, repair, tools and more'],
  ]
  return (
    <>
      <h2>What changed?</h2>
      <ul className="list menu">
        {rows.map(([to, title, sub]) => <li key={title}><button onClick={() => open(to)}><span className="main"><b>{title}</b><span>{sub}</span></span><Icon name="next" /></button></li>)}
      </ul>
      {state.length > 0 && (
        <section className="log">
          <h3>Changed today</h3>
          <ol>{state.map((a, i) => <li key={i}><span>{a.label}</span>{ops.actionCost(a) > 0 && <b>{ops.rupees(ops.actionCost(a))}</b>}</li>).reverse()}</ol>
          <div className="pair">
            <button className="btn quiet" onClick={undo}>Undo the latest</button>
            <button className="btn quiet" onClick={() => (sure ? clear() : setSure(true))}>{sure ? `Yes, remove all ${state.length}` : 'Start the day again'}</button>
          </div>
        </section>
      )}
    </>
  )
}

function Need({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const [site, setSite] = useState<SiteId>(first ?? 'virar')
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
      <Stepper label={`${cap(TRADE_NAME[trade][1])} needed`} value={need + change} set={(n) => setMore(n - need)} min={0} max={30} />
      <p className="soft">Planned: {need}. There now: {ops.cell(state, site, trade).crew.length}.</p>
      <Confirm next={next}>{next ? `Save, ${ops.site(site).name} needs ${need + change}` : 'No change yet'}</Confirm>
    </>
  )
}

function Hire() {
  const { state } = useApp()
  const [name, setName] = useState('')
  const [trade, setTrade] = useState<Trade>('helper')
  const [place, setPlace] = useState<PlaceId>('camp')
  const ok = name.trim().length > 1
  return (
    <>
      <h2>Add a worker</h2>
      <label className="field"><span>Name</span><input id="hire-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <TradePick value={trade} set={setTrade} />
      <Pick label="Starts at" value={place} set={setPlace} options={[['camp', 'Labour camp'], ...SITES.map((s) => [s.id, s.name] as [PlaceId, string])]} />
      <Confirm next={ok ? ops.withHire(state, name.trim(), trade, place) : null}>{ok ? `Add ${name.trim()}, ${ops.rupees(DAY_RATE[trade])} a day` : 'Enter a name first'}</Confirm>
    </>
  )
}

function Late() {
  const { state } = useApp()
  const [item, setItem] = useState<Item>('cement')
  const [site, setSite] = useState<SiteId>('virar')
  const [days, setDays] = useState(1)
  const sites = SITES.filter((s) => s.stock[item]).map((s) => s.id)
  const at = sites.includes(site) ? site : sites[0]
  const k = ops.stockAt(state, at, item)!
  return (
    <>
      <h2>Late delivery</h2>
      <Pick label="Material" value={item} set={setItem} options={ITEMS.map((i) => [i, ITEM_NAME[i]])} />
      <SitePick value={at} set={setSite} sites={sites} />
      <Stepper label="Days late" value={days} set={setDays} min={1} max={6} />
      <p className="soft">Was due {cap(k.truck)}. Now {cap(ops.workday(k.days + days))}.</p>
      <Confirm next={ops.withDelay(state, at, item, days)}>Save the delay</Confirm>
    </>
  )
}

function Payment({ id: first }: { id?: string }) {
  const { state } = useApp()
  const [id, setId] = useState(first ?? 'school')
  const [days, setDays] = useState(2)
  const row = ops.cashbook(state).rows.find((r) => r.id === id)!
  return (
    <>
      <h2>Late payment</h2>
      <Pick label="Which payment" value={id} set={setId} options={CASH.coming.map((c) => [c.id, c.what])} />
      <Stepper label="Days later" value={days} set={setDays} min={1} max={14} />
      <p className="soft">{ops.rupees(Math.abs(row.amount))}, was {row.day}. Now {ops.dateLabel(row.inDays + days)}.</p>
      <Confirm next={ops.withLatePayment(state, id, days)}>Save the new date</Confirm>
    </>
  )
}

function Expense({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const [site, setSite] = useState<SiteId>(first ?? 'virar')
  const [kind, setKind] = useState<string>('Transport')
  const [text, setText] = useState('')
  const amount = Number(text.replace(/\D/g, ''))
  return (
    <>
      <h2>Money spent</h2>
      <label className="field big"><span>Amount in rupees</span><input id="expense-amount" inputMode="numeric" placeholder="0" value={amount ? amount.toLocaleString('en-IN') : ''} onChange={(e) => setText(e.target.value.slice(0, 12))} /></label>
      <SitePick value={site} set={setSite} />
      <Pick label="Spent on" value={kind} set={setKind} options={EXPENSE_KINDS.map((k) => [k as string, k as string])} />
      <Confirm next={amount ? ops.withExpense(state, site, kind, amount) : null}>{amount ? `Save ${ops.rupees(amount)}` : 'Enter an amount first'}</Confirm>
    </>
  )
}

function Progress({ site }: { site: SiteId }) {
  const { state } = useApp()
  const s = ops.site(site)
  const p = ops.project(state, site)
  const [done, setDone] = useState(p.done)
  return (
    <>
      <h2>{s.name} progress</h2>
      <div className="grow"><Building kind={s.kind} done={done} spent={p.spentPct} /></div>
      <Stepper label="Built" value={done} set={setDone} min={0} max={100} unit="%" />
      <p className="soft">Planned by now: {s.planned}%. Due {s.due}.</p>
      <Confirm next={done !== p.done ? ops.withProgress(state, site, done) : null}>{done !== p.done ? `Save ${done}% built` : 'No change yet'}</Confirm>
    </>
  )
}

function StockSheet({ site, item }: { site: SiteId; item: Item }) {
  const { state } = useApp()
  const k = ops.stockAt(state, site, item)!
  const [mode, setMode] = useState<'use' | 'late'>('use')
  const step = item === 'cement' ? 5 : 50
  const [used, setUsed] = useState(k.today)
  const [days, setDays] = useState(1)
  return (
    <>
      <h2>{ITEM_NAME[item]} at {ops.site(site).name}</h2>
      <dl className="trio">
        <div><dt>In store</dt><dd>{k.have.toLocaleString('en-IN')} <small>{ITEM_UNIT[item][1]}</small></dd></div>
        <div><dt>Used a day</dt><dd>{k.perDay.toLocaleString('en-IN')}</dd></div>
        <div><dt>Next truck</dt><dd>{cap(k.truck).slice(0, 3)}</dd></div>
      </dl>
      {k.short > 0 && <StockFix site={site} item={item} />}
      <Pick label="Record" value={mode} set={setMode} options={[['use', "Today's use"], ['late', 'Truck is late']]} />
      {mode === 'use' ? (
        <>
          <Stepper label="Used today" value={used} set={setUsed} min={0} max={k.have} step={step} />
          <Confirm next={used !== k.today ? ops.withUse(state, site, item, used) : null}>{used !== k.today ? `Save ${ops.qty(used, item)} used` : 'No change yet'}</Confirm>
        </>
      ) : (
        <>
          <Stepper label="Days late" value={days} set={setDays} min={1} max={6} />
          <Confirm next={ops.withDelay(state, site, item, days)}>Now due {cap(ops.workday(k.days + days))}</Confirm>
        </>
      )}
    </>
  )
}
