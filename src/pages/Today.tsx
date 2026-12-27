import { useState, type ReactNode } from 'react'
import { DATASET_NAME, toPayday, ITEM_NAME, TRADES, TRADE_NAME, type SiteId, type Trade } from '../domain/data'
import { LANG_SHORT, setLang, useLang, useT, type Lang } from '../services/i18n'
import { calendar } from '../domain/events'
import { comingSoon, eventSheet } from './Calendar'
import { amountOf, dayLabel, dayName, dayWord, itemWord, people as crew, phrase, say, tradeWord } from '../services/words'
import { CashArt, ClipboardArt, HookPortrait, ItemArt, PairPortrait, Portrait, TruckArt, WorkerArt } from '../components/Art'
import { Icon, type IconName } from '../components/Icon'
import * as ops from '../domain/ops'
import { Face, SitePicture } from '../components/SitePhotos'
import { cap, pctSpent, useApp, useSites, type Sheet } from '../app/shared'
import { SuppliersCard } from './Contacts'
import { NoSites, pace as paceOf } from './Sites'
import type { WorkerFilter } from './Workers'

export interface Todo { key: string; tone: 'people' | 'stock' | 'roll' | 'cash' | 'site'; flag: string; big: string; text: string; sub: string; art: ReactNode; to: Sheet; act?: string }

/** Everything waiting for a decision, most costly first. */
export function todoList(state: ops.State, only?: SiteId[]): Todo[] {
  const every = only ? ops.siteDecisions(state).filter((d) => only.includes(d.site)) : ops.decisions(state)
  // A company without workers has nobody to send: one line for each site says to add them.
  const nobody = !only && !ops.everyone(state).length
  const raw = nobody ? every.filter((d) => d.kind !== 'gap') : every
  const hire: Todo[] = !nobody ? [] : ops.working(state).flatMap((s) => {
    const gaps = every.flatMap((d) => (d.kind === 'gap' && d.site === s.id ? [d] : []))
    const n = gaps.reduce((sum, d) => sum + d.short, 0)
    return n ? [{ key: `${s.id}-hire`, tone: 'people' as const, flag: s.name, big: say(`${n} needed`, `${n} हवेत`, `${n} चाहिए`), text: say(n === 1 ? 'Worker' : 'Workers', 'कामगार', 'मज़दूर'), sub: gaps.map((d) => crew(d.short, d.trade)).join(', '), art: <WorkerArt trade={gaps[0].trade} />, to: { kind: 'hire', site: s.id } as Sheet, act: say('Add workers', 'कामगार जोडा', 'मज़दूर जोड़ें') }] : []
  })
  const list: Todo[] = raw.map((d) => {
    if (d.kind === 'cash') return { key: 'cash', tone: 'cash', flag: dayLabel(ops.cashbook(state).first?.inDays ?? 0), big: ops.rupees(d.short), text: say("Cash short", 'पैसे कमी', 'पैसे कम'), sub: say("Bills due first", 'आधी बिले', 'पहले बिल'), art: <CashArt />, to: { kind: 'cash' }, act: say('See dates', 'तारखा पहा', 'तारीखें देखें') }
    const s = ops.site(state, d.site)
    if (d.kind === 'gap') return { key: d.site + d.trade, tone: 'people', flag: s.name, big: `${d.short} ${say("short", 'कमी', 'कम')}`, text: cap(tradeWord(d.trade, d.short !== 1)), sub: s.today, art: <WorkerArt trade={d.trade} />, to: { kind: 'place', place: d.site }, act: say('Send people', 'माणसे पाठवा', 'लोग भेजें') }
    return { key: d.site + d.item, tone: 'stock', flag: s.name, big: d.item === 'blocks' ? d.short.toLocaleString('en-IN') : amountOf(d.short, d.item), text: `${itemWord(d.item)} ${say("short", 'कमी', 'कम')}`, sub: `${say("Truck", 'गाडी', 'गाड़ी')} ${cap(dayWord(ops.stockAt(state, d.site, d.item)!.truck))}`, art: <ItemArt item={d.item} />, to: { kind: 'stock', site: d.site, item: d.item }, act: say('Sort out', 'सोडवा', 'ठीक करें') }
  })
  const unsent: Todo[] = ops.working(state).filter((s) => (!only || only.includes(s.id)) && !ops.hasReported(state, s.id)).map((s) => ({
    key: `${s.id}-roll`, tone: 'roll', flag: s.name, big: `${ops.everyone(state).filter((w) => ops.whereIs(state, w) === s.id).length} ${say("to mark", 'बाकी', 'बाकी')}`, text: say("Attendance", 'हजेरी', 'हाज़िरी'), sub: say("Not sent yet", 'अजून आली नाही', 'अभी नहीं आई'), art: <ClipboardArt />, to: { kind: 'attendance', site: s.id }, act: say('Mark', 'लावा', 'लगाएं'),
  }))
  return [...hire, ...list, ...unsent]
}

/** The same list with each site's missing people on one line and its material on another, so a page of it stays short. */
export function todoLines(state: ops.State, only?: SiteId[]): Todo[] {
  const rest = todoList(state, only).filter((d) => d.tone === 'cash' || d.tone === 'roll' || d.to.kind === 'hire')
  const nobody = rest.some((d) => d.to.kind === 'hire')
  const lines = ops.sites(state).filter((s) => !only || only.includes(s.id)).flatMap((s) => {
    const all = ops.siteDecisions(state, s.id)
    const gaps = nobody ? [] : all.flatMap((d) => (d.kind === 'gap' ? [d] : [])), stock = all.flatMap((d) => (d.kind === 'stock' ? [d] : []))
    const n = gaps.reduce((sum, d) => sum + d.short, 0)
    const canSend = !only && gaps.some((d) => ops.suggest(state, s.id, d.trade).length)
    const out: Todo[] = []
    if (n) out.push({ key: `${s.id}-gaps`, tone: 'people', flag: s.name, big: `${n}`, text: say(`${n} ${n === 1 ? 'worker' : 'workers'} short`, `${n} कामगार कमी`, `${n} मज़दूर कम`), sub: gaps.map((d) => crew(d.short, d.trade)).join(', '), art: <WorkerArt trade={gaps[0].trade} />, to: canSend || only ? { kind: 'place', place: s.id } : { kind: 'hire', site: s.id }, act: canSend ? say('Send people', 'माणसे पाठवा', 'लोग भेजें') : only ? say('See who', 'कोण ते पहा', 'देखें कौन') : say('Add workers', 'कामगार जोडा', 'मज़दूर जोड़ें') })
    if (stock.length) out.push({ key: `${s.id}-stock`, tone: 'stock', flag: s.name, big: '', text: say(`${cap(ops.listOf(stock.map((d) => ITEM_NAME[d.item].toLowerCase())))} running out`, `${stock.map((d) => itemWord(d.item)).join(', ')} संपत आले`, `${stock.map((d) => itemWord(d.item)).join(', ')} ख़त्म हो रहा`), sub: stock.map((d) => `${amountOf(d.short, d.item)} ${say('short before', 'कमी,', 'कम,')} ${cap(dayWord(ops.stockAt(state, s.id, d.item)!.truck))}`).join(', '), art: <ItemArt item={stock[0].item} />, to: stock.length === 1 ? { kind: 'stock', site: s.id, item: stock[0].item } : { kind: 'place', place: s.id }, act: say('Sort out', 'सोडवा', 'ठीक करें') })
    return out
  })
  return [...rest.filter((d) => d.tone === 'cash'), ...rest.filter((d) => d.to.kind === 'hire'), ...lines, ...rest.filter((d) => d.tone === 'roll')]
}

/** Good-to-know tiles that fill the grid when there are fewer than six problems. */
function calmList(state: ops.State, only?: SiteId[]): Todo[] {
  const { lowest } = ops.cashbook(state)
  const slow = ops.sites(state).filter((s) => !only || only.includes(s.id)).map((s) => ({ s, p: ops.project(state, s.id) })).sort((a, b) => b.p.behind - a.p.behind)[0]
  const next = calendar(state).find((e) => e.kind === 'truck' && (!only || only.includes(e.site!)))
  const loads = next ? calendar(state).filter((e) => e.kind === 'truck' && e.date === next.date && (!only || only.includes(e.site!))).length : 0
  const free = ops.headcount(state, 'camp')
  return [
    ...(!only && lowest.balance >= 0 ? [{ key: 'cash', tone: 'cash' as const, flag: dayLabel(lowest.inDays), big: ops.rupees(lowest.balance), text: say("Lowest cash", 'सर्वात कमी', 'सबसे कम'), sub: say("After wages and bills", 'मजुरी आणि बिलांनंतर', 'मज़दूरी और बिल के बाद'), art: <CashArt />, to: { kind: 'cash' } as Sheet }] : []),
    ...(slow && slow.p.behind > 0 ? [{ key: 'slow', tone: 'site' as const, flag: slow.s.name, big: `${slow.p.behind}%`, text: say("Behind plan", 'योजनेमागे', 'योजना से पीछे'), sub: slow.s.project, art: <SitePicture site={slow.s.id} />, to: { kind: 'progress', site: slow.s.id } as Sheet }] : []),
    ...(next ? [{ key: 'truck', tone: 'stock' as const, flag: `${dayName(next.date)} ${Number(next.date.slice(8))}`, big: `${loads} ${say(loads === 1 ? 'truck' : 'trucks', loads === 1 ? 'गाडी' : 'गाड्या', loads === 1 ? 'गाड़ी' : 'गाड़ियां')}`, text: say("Next delivery", 'पुढची डिलिव्हरी', 'अगली डिलीवरी'), sub: '', art: <TruckArt />, to: { kind: 'stock', site: next.site!, item: next.item! } as Sheet }] : []),
    ...(!only ? [{ key: 'free', tone: 'roll' as const, flag: say("Camp", 'कॅम्प', 'कैंप'), big: `${free} ${say("free", 'मोकळे', 'खाली')}`, text: say("Can be sent", 'पाठवू शकता', 'भेज सकते हैं'), sub: '', art: <PairPortrait />, to: { kind: 'place', place: 'camp' } as Sheet }] : []),
    ...(!only ? [{ key: 'wages', tone: 'cash' as const, flag: toPayday() ? dayWord('Saturday') : dayLabel(0), big: ops.weeklyWages(state) < 1e5 ? ops.rupees(ops.weeklyWages(state)) : `₹${(ops.weeklyWages(state) / 1e5).toFixed(2)} L`, text: toPayday() ? say("Wages so far", 'आतापर्यंत मजुरी', 'अब तक मज़दूरी') : say("Wages due", 'मजुरी देणे', 'मज़दूरी बाकी'), sub: '', art: <CashArt />, to: { kind: 'cash' } as Sheet }] : []),
  ]
}

function ComingUp() {
  const { state, open, money, me } = useApp()
  const soon = comingSoon(state, money ? undefined : me.sites)
  if (!soon.length) return <p className="empty">{say('Nothing in the next two weeks.', 'पुढील दोन आठवड्यांत काही नाही.', 'अगले दो हफ़्तों में कुछ नहीं।')}</p>
  return (
    <ul className="coming-up">
      {soon.map((e) => {
        const to = eventSheet(e) ?? { kind: 'date' as const, date: e.date }
        return (
          <li key={e.key}><button onClick={() => open(to)}>
            <span className={`day ${e.kind === 'finish' ? 'handover' : ''}`}>{dayName(e.date)}<b>{Number(e.date.slice(8))}</b></span>
            <span><strong>{phrase(e.title)}</strong><small className={e.kind === 'income' ? 'ok' : ''}>{phrase(e.sub)}</small></span>
          </button></li>
        )
      })}
    </ul>
  )
}

export function Today({ showWorkers, showCalendar }: { showWorkers: (f: WorkerFilter) => void; showCalendar: () => void }) {
  const { state, open, role, me } = useApp()
  const sites = useSites()
  const t = useT()
  const lang = useLang()
  const [find, setFind] = useState('')
  const only = role === 'supervisor' ? me.sites : undefined, onlySite = only?.length === 1 ? only[0] : undefined
  const todo = todoList(state, only)
  const filled = [...todo, ...calmList(state, only)].slice(0, 6)
  const tiles = filled.length >= 3 ? filled.slice(0, filled.length - (filled.length % 3)) : filled
  const quick: [IconName, string, Sheet | null][] = [
    ['plus', t('Report'), { kind: 'report' }], ['phone', t('Contacts'), { kind: 'contacts' }], ['roll', t('Attendance'), onlySite ? { kind: 'attendance', site: onlySite } : { kind: 'who' }], ['rupee', t('Expense'), { kind: 'expense', site: only?.[0] }],
    ['truck', t('LateTruck'), { kind: 'late' }], ['calendar', t('Calendar'), null],
  ]
  const running = sites.filter((s) => !ops.stopped(state, s.id)).length
  const all = ops.everyone(state).filter((w) => !only || only.includes(ops.whereIs(state, w)))
  const inNow = (tr: Trade) => all.filter((w) => w.trade === tr && ops.isIn(state, w)).length

  return (
    <main className="page home">
      <div className="searchrow">
        <label className="search">
          <Icon name="search" />
          <input type="search" id="find-any" placeholder={t('SearchAny')} aria-label={t('SearchAny')} value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
        <div className="langmini phone-lang" role="group" aria-label={t('Language')}>
          {(['en', 'mr', 'hi'] as Lang[]).map((l) => (
            <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_SHORT[l]}</button>
          ))}
        </div>
      </div>
      {find.trim() ? <Results text={find.trim().toLowerCase()} /> : !sites.length ? <NoSites /> : (
        <>
          <div className="shortcuts">{quick.map(([icon, label, to]) => <button key={label} onClick={() => (to ? open(to) : showCalendar())}><i><Icon name={icon} /></i>{label}</button>)}</div>

          <section>
            <header>
              <h2>{t('Today')} <span className={`tally ${todo.length ? '' : 'none'}`}>{todo.length ? `${todo.length} ${t('ToFix')}` : t('AllSorted')}</span></h2>
              {todo.length > 0 && <button className="textbtn" onClick={() => open({ kind: 'todo' })}>{t('SeeAll')}</button>}
            </header>
            <ul className="tiles">
              {tiles.map((ti, i) => (
                <li key={ti.key}>
                  <button className={`tile ${ti.tone} ${i === 0 && todo.length > 0 && ti.tone !== 'roll' ? 'loud' : ''}`} onClick={() => open(ti.to)}>
                    <span className="flag">{ti.flag}</span>
                    <b>{ti.big}</b><strong>{ti.text}</strong>
                    <span className="art">{ti.art}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2>{t('WhosIn')}</h2>
            <ul className="rounds">
              {TRADES.map((tr) => <li key={tr}><button onClick={() => showWorkers(tr)}><Portrait trade={tr} /><b>{inNow(tr)}</b>{cap(tradeWord(tr, true))}</button></li>)}
              {!only && <li><button onClick={() => showWorkers('free')}><PairPortrait /><b>{ops.headcount(state, 'camp')}</b>{t('Free')}</button></li>}
              <li><button onClick={() => showWorkers('absent')}><HookPortrait /><b>{all.filter((w) => !ops.isIn(state, w)).length}</b>{t('Absent')}</button></li>
            </ul>
          </section>

          {role !== 'supervisor' && <SuppliersCard />}

          <section>
            <header><h2>{t('ComingUp')}</h2><button className="textbtn" onClick={showCalendar}>{t('Calendar')}</button></header>
            <ComingUp />
          </section>

          <section>
            <h2>{running === sites.length ? running : `${running} / ${sites.length}`} {t(sites.length === 1 ? 'SiteRunning' : 'SitesRunning')}</h2>
            <ul className="feed">{sites.map((s) => <li key={s.id}><SiteCard id={s.id} /></li>)}</ul>
          </section>
          {DATASET_NAME && <p className="soft end-note">{DATASET_NAME}.</p>}
        </>
      )}
    </main>
  )
}

function SiteCard({ id }: { id: SiteId }) {
  const { state, open, money } = useApp()
  const s = ops.site(state, id)
  const p = ops.project(state, id)
  const trouble = ops.siteDecisions(state, id)
  const first = trouble[0]
  const reported = ops.hasReported(state, id)
  const stop = ops.stopped(state, id)
  const heavy = money && p.spentPct - p.done > 5
  const pace = paceOf(p.behind)
  return (
    <button className="sitecard" onClick={() => open({ kind: 'place', place: id })}>
      <span className="photo">
        <SitePicture site={id} />
        {first ? <span className="ribbon">{first.kind === 'gap' ? `${crew(first.short, first.trade)} ${say("short", 'कमी', 'कम')}` : say(`${ITEM_NAME[first.item]} running out`, `${itemWord(first.item)} संपत आले`, `${itemWord(first.item)} ख़त्म हो रहा`)}{trouble.length > 1 && <small>{say(`and ${trouble.length - 1} more`, `आणखी ${trouble.length - 1}`, `और ${trouble.length - 1}`)}</small>}</span>
          : !reported ? <span className="ribbon wait">{say('Attendance not sent', 'हजेरी आली नाही', 'हाज़िरी नहीं आई')}</span>
            : stop && <span className="ribbon wait">Stopped, {stop.why.toLowerCase()}</span>}
        <span className="count">{ops.headcount(state, id)} {reported ? say("in", 'हजर', 'हाज़िर') : say("expected", 'अपेक्षित', 'अपेक्षित')}</span>
      </span>
      <span className="info">
        <span className="title"><strong>{s.name}</strong><b className={p.behind > 3 ? 'slow' : ''}>{p.done}%<span> {say('built', 'पूर्ण', 'पूरा')}</span></b></span>
        <span className="sub"><span>{ops.workToday(state, id)}</span>{money && <span>{ops.rupees(ops.wagesAt(state, id))} {say('wages', 'मजुरी', 'मज़दूरी')}</span>}</span>
        <span className={`foot ${heavy ? 'bad' : ''}`}>{money ? say(`${pctSpent(p.spentPct, p.spent)} of budget spent, ${pace.toLowerCase()}`, `बजेटचा ${pctSpent(p.spentPct, p.spent)} खर्च, ${pace}`, `बजट का ${pctSpent(p.spentPct, p.spent)} खर्च, ${pace}`) : pace}</span>
      </span>
    </button>
  )
}

function Results({ text }: { text: string }) {
  const { state, open, role, me } = useApp()
  const people = ops.everyone(state).filter((w) => role !== 'supervisor' || me.sites.includes(ops.whereIs(state, w))).filter((w) => w.name.toLowerCase().includes(text) || TRADE_NAME[w.trade].some((n) => n.startsWith(text)))
  const all = useSites()
  const sites = all.filter((s) => `${s.name} ${s.project} ${s.today}`.toLowerCase().includes(text))
  const stock = ops.items(state).filter((i) => ITEM_NAME[i].toLowerCase().includes(text)).flatMap((item) => all.filter((s) => ops.stockAt(state, s.id, item)).map((s) => ({ s, item })))
  if (!people.length && !sites.length && !stock.length) return <p className="empty">Nothing found. Try a name, a trade, a site or a material.</p>
  return (
    <div className="results">
      {sites.length > 0 && <section><h2>Sites</h2><ul className="list">{sites.map((s) => (
        <li key={s.id}><button onClick={() => open({ kind: 'place', place: s.id })}><span className="main"><b>{s.name}</b><span>{s.project}</span></span><Icon name="next" /></button></li>
      ))}</ul></section>}
      {stock.length > 0 && <section><h2>Material</h2><ul className="list">{stock.map(({ s, item }) => (
        <li key={s.id + item}><button onClick={() => open({ kind: 'stock', site: s.id, item })}><span className="main"><b>{ITEM_NAME[item]}</b><span>{s.name}</span></span><span className="end">{ops.qty(ops.stockAt(state, s.id, item)!.have, item)}</span></button></li>
      ))}</ul></section>}
      {people.length > 0 && <section><h2>Workers <span>{people.length}</span></h2><ul className="list">{people.slice(0, 30).map((w) => {
        const at = ops.whereIs(state, w)
        return <li key={w.id}><button onClick={() => open({ kind: 'person', id: w.id })}><Face worker={w} trade={w.trade} /><span className="main"><b>{w.name}</b><span>{cap(TRADE_NAME[w.trade][0])}, {at === 'camp' ? 'Labour camp' : ops.site(state, at).name}</span></span>{!ops.isIn(state, w) && <span className="end"><em className="bad">Absent</em></span>}</button></li>
      })}</ul></section>}
    </div>
  )
}

/** The full list behind "See all". */
export function TodoSheet() {
  const { state, open, role, me } = useApp()
  const list = todoList(state, role === 'supervisor' ? me.sites : undefined)
  return (
    <>
      <h2>{list.length ? say(`${list.length} to sort out`, `${list.length} सुधारणे बाकी`, `${list.length} ठीक करना बाकी`) : say("All sorted", 'सर्व ठीक आहे', 'सब ठीक है')}</h2>
      <ul className="list menu">
        {list.map((t) => (
          <li key={t.key}><button onClick={() => open(t.to)}><span className={`mini ${t.tone}`}>{t.art}</span><span className="main"><b>{t.text}, {t.big}</b><span>{t.flag}. {t.sub}</span></span><Icon name="next" /></button></li>
        ))}
      </ul>
    </>
  )
}
