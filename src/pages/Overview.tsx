import type { ReactNode } from 'react'
import { TRADES, USUAL_RATE, type SiteId, type Trade } from '../domain/data'
import { useT } from '../services/i18n'
import { comingSoon, eventSheet } from './Calendar'
import { HookPortrait, PairPortrait, Portrait } from '../components/Art'
import { Hat } from '../components/Hat'
import { Icon, type IconName } from '../components/Icon'
import * as ops from '../domain/ops'
import { Bars, cap, pctSpent, Plate, useApp, useSites, type Sheet } from '../app/shared'
import { SuppliersCard } from './Contacts'
import { SitePicture } from '../components/SitePhotos'
import { todoLines } from './Today'
import type { WorkerFilter } from './Workers'
import { dayLabel, dayName, phrase, say, shortDate, tradeWord } from '../services/words'

export interface Links { showWorkers: (f: WorkerFilter) => void; showCalendar: () => void; showMoney: () => void }

/** Today on a computer: each site, what needs doing, and the money, for one site or twenty. */
export function Overview({ showWorkers, showCalendar, showMoney, tools }: Links & { tools: ReactNode }) {
  const { state, open, role, me, money } = useApp()
  const t = useT()
  const sites = useSites()
  const only = role === 'supervisor' ? me.sites : undefined
  const todo = todoLines(state, only), most = sites.length > 1 ? 4 : 5
  const people = ops.everyone(state).filter((w) => !only || only.includes(ops.whereIs(state, w)))
  // Only the next payday, and none until someone is paid.
  const soon = comingSoon(state, only).filter((e) => e.kind !== 'wages' || (people.length > 0 && e.key === 'wages')).slice(0, 3)
  const office = role !== 'supervisor'

  const fixes = (
    <section className="card">
      <header>
        <h2>{todo.length ? say('Needs you', 'तुमचे लक्ष हवे', 'आपका ध्यान चाहिए') : t('AllSorted')}{todo.length > 0 && <b className="tally">{todo.length}</b>}</h2>
        {todo.length > most && <button className="textbtn" onClick={() => open({ kind: 'todo' })}>{t('SeeAll')}</button>}
      </header>
      {todo.length ? (
        <ul className="list menu">
          {todo.slice(0, most).map((d) => (
            <li key={d.key}><button onClick={() => open(d.to)}>
              <span className={`mini ${d.tone}`}>{d.art}</span>
              <span className="main"><b>{sites.length > 1 && d.tone !== 'cash' && `${d.flag}: `}{d.key.endsWith('-gaps') || !d.big || d.key.endsWith('-stock') ? d.text : `${d.text}, ${d.big}`}</b><span>{d.tone === 'cash' ? `${d.flag}. ${d.sub}` : d.sub}</span></span>
              <span className="do">{d.act}</span>
            </button></li>
          ))}
        </ul>
      ) : <p className="soft">{say('Every site has its people and material for today.', 'आज सर्व साईटवर माणसे आणि साहित्य आहे.', 'आज हर साइट पर लोग और सामान है।')}</p>}
    </section>
  )

  return (
    <main className="page p-today">
      <div className="pagehead"><h1>{t('Today')}</h1><div>{tools}</div></div>
      <div className="overview">
        <div className="maincol">
          {sites.length > 1 && fixes}
          {sites.length === 1 ? <SiteToday id={sites[0].id} /> : (
            <section className="card">
              <header><h2>{t('Sites')}</h2>{office && <button className="textbtn" onClick={() => open({ kind: 'start' })}>{say('Add a site', 'साईट जोडा', 'साइट जोड़ें')}</button>}</header>
              <ul className="siterows">{sites.map((s) => <li key={s.id}><SiteRow id={s.id} /></li>)}</ul>
            </section>
          )}
          {sites.length === 1 && fixes}
        </div>
        <div className="sidecol">
          {money && <Cash showMoney={showMoney} />}
          {office && <SuppliersCard />}
          {office && money && <SetUp />}
          {people.length > 0 && (
            <section className="card">
              <header><h2>{t('WhosIn')}</h2><button className="textbtn" onClick={() => showWorkers(null)}>{t('Workers')}</button></header>
              <ul className="rounds">
                {TRADES.filter((tr) => people.some((w) => w.trade === tr)).map((tr) => <Round key={tr} n={people.filter((w) => w.trade === tr && ops.isIn(state, w)).length} label={cap(tradeWord(tr, true))} art={<Portrait trade={tr} />} go={() => showWorkers(tr)} />)}
                {office && ops.headcount(state, 'camp') > 0 && <Round n={ops.headcount(state, 'camp')} label={t('Free')} art={<PairPortrait />} go={() => showWorkers('free')} />}
                {people.some((w) => !ops.isIn(state, w)) && <Round n={people.filter((w) => !ops.isIn(state, w)).length} label={t('Absent')} art={<HookPortrait />} go={() => showWorkers('absent')} />}
              </ul>
            </section>
          )}
          <section className="card">
            <header><h2>{t('ComingUp')}</h2><button className="textbtn" onClick={showCalendar}>{t('Calendar')}</button></header>
            {soon.length ? (
              <ul className="soon">
                {soon.map((e) => (
                  <li key={e.key}><button onClick={() => open(eventSheet(e) ?? { kind: 'date', date: e.date })}>
                    <span className={`day ${e.kind === 'finish' ? 'handover' : ''}`}>{dayName(e.date)}<b>{Number(e.date.slice(8))}</b></span>
                    <span><strong>{phrase(e.title)}</strong><small>{phrase(e.sub)}</small></span>
                  </button></li>
                ))}
              </ul>
            ) : <p className="soft">{say('Nothing in the next two weeks.', 'पुढील दोन आठवड्यांत काही नाही.', 'अगले दो हफ़्तों में कुछ नहीं।')}</p>}
          </section>
        </div>
      </div>
    </main>
  )
}

const Round = ({ n, label, art, go }: { n: number; label: string; art: ReactNode; go: () => void }) =>
  <li><button onClick={go}>{art}<b>{n}</b>{label}</button></li>

/** One line for a site, when there are several to compare. */
function SiteRow({ id }: { id: SiteId }) {
  const { state, open, money } = useApp()
  const t = useT()
  const s = ops.site(state, id), p = ops.project(state, id), f = ops.finishDate(state, id), stop = ops.stopped(state, id)
  const here = ops.headcount(state, id), need = TRADES.reduce((n, tr) => n + ops.cell(state, id, tr).need, 0)
  const late = !f.finished && (f.late ?? 0) > 0, heavy = money && p.spentPct - p.done > 5
  return (
    <button className="siterow" onClick={() => open({ kind: 'place', place: id })}>
      <span className="thumb"><SitePicture site={id} /></span>
      <span className="who2"><Plate site={id} /><small className={stop ? 'bad' : ''}>{stop ? t('Stopped') : ops.workToday(state, id)}</small></span>
      <span><small>{ops.hasReported(state, id) ? say('People in', 'आलेली माणसे', 'आए लोग') : say('Expected', 'अपेक्षित', 'अपेक्षित')}</small><b className={here < need ? 'bad' : ''}>{here}{need > 0 && <i> / {need}</i>}</b></span>
      <span><small>{say('Built', 'काम', 'काम')}</small><b>{p.done}%</b></span>
      {money && <span><small>{say('Spent', 'खर्च', 'खर्च')}</small><b className={heavy ? 'bad' : ''}>{pctSpent(p.spentPct, p.spent)}</b></span>}
      <span><small>{say('Handover', 'ताबा', 'सौंपना')}</small><b>{shortDate(s.finish)}</b></span>
      <span className="state"><b className={late ? 'bad' : ''}>{f.finished ? t('Done') : late ? say(`${f.late} days late`, `${f.late} दिवस उशीर`, `${f.late} दिन देरी`) : f.likely ? t('OnTrack') : say('Not started', 'सुरू नाही', 'शुरू नहीं')}</b></span>
      <Icon name="next" />
    </button>
  )
}

function SiteToday({ id }: { id: SiteId }) {
  const { state, open, money } = useApp()
  const t = useT()
  const s = ops.site(state, id), p = ops.project(state, id), f = ops.finishDate(state, id), stop = ops.stopped(state, id)
  const here = ops.headcount(state, id), need = TRADES.reduce((n, tr) => n + ops.cell(state, id, tr).need, 0)
  const late = !f.finished && (f.late ?? 0) > 0
  const acts: [IconName, string, Sheet][] = [
    ['roll', t('Attendance'), { kind: 'attendance', site: id }],
    ['rise', say('Progress', 'प्रगती', 'प्रगति'), { kind: 'progress', site: id }],
    ['rupee', t('Expense'), { kind: 'expense', site: id }],
  ]
  return (
    <article className="card ovsite" aria-label={s.name}>
      <button className="ovpic" onClick={() => open({ kind: 'place', place: id })} aria-label={s.name}><SitePicture site={id} /></button>
      <div className="ovbody">
        <button className="ovname" onClick={() => open({ kind: 'place', place: id })}>
          <Plate site={id} />
          {stop && <em>{t('Stopped')}</em>}
          <Icon name="next" />
        </button>
        <p className="ovwork"><strong>{ops.workToday(state, id)}</strong><span>{s.project}</span></p>
        <dl>
          <div><dt>{ops.hasReported(state, id) ? say('People in', 'आलेली माणसे', 'आए लोग') : say('Expected', 'अपेक्षित', 'अपेक्षित')}</dt><dd className={here < need ? 'bad' : ''}>{here}{need > 0 && <small> / {need}</small>}</dd></div>
          {money && <div><dt>{say('Wages today', 'आजची मजुरी', 'आज की मज़दूरी')}</dt><dd>{ops.rupees(ops.wagesAt(state, id))}</dd></div>}
          <div><dt>{say('Handover', 'ताबा', 'सौंपना')}</dt><dd className={late ? 'bad' : ''}>{shortDate(s.finish)}{late && <small> {say(`${f.late} days late`, `${f.late} दिवस उशीर`, `${f.late} दिन देरी`)}</small>}</dd></div>
        </dl>
        <Bars done={p.done} spent={p.spentPct} amount={p.spent} />
        <div className="ovacts">{acts.map(([icon, label, to]) => <button key={icon} className="chipbtn" onClick={() => open(to)}><Icon name={icon} />{label}</button>)}</div>
      </div>
    </article>
  )
}

function Cash({ showMoney }: { showMoney: () => void }) {
  const { state, open } = useApp()
  const t = useT()
  const { lowest } = ops.cashbook(state), bank = ops.bankOf(state), wages = ops.weeklyWages(state)
  return (
    <section className="card ovcash">
      <header><h2>{t('Money')}</h2><button className="textbtn" onClick={showMoney}>{t('Cashflow')}</button></header>
      <button className="ovbank" onClick={() => open({ kind: 'bank' })}><span>{phrase('In the bank')}</span><b>{ops.rupees(bank)}</b></button>
      <p className="line"><span>{say("This week's wages so far", 'या आठवड्याची मजुरी', 'इस हफ़्ते की मज़दूरी')}</span><b>{ops.rupees(wages)}</b></p>
      {lowest.balance < bank && <p className="line"><span>{t('Lowest')}, {dayLabel(lowest.inDays)}</span><b className={lowest.balance < 0 ? 'bad' : ''}>{ops.rupees(lowest.balance)}</b></p>}
    </section>
  )
}

/** What a new company still has to fill in. Each line goes away once it's done. */
export function SetUp({ all = false }: { all?: boolean }) {
  const { state, open, money } = useApp()
  const rates = ops.ratesOf(state)
  const nobody = !ops.everyone(state).length
  // Set-up is over once there are people and a bank balance.
  if (!all && !nobody && ops.bankOf(state)) return null
  const steps: [show: boolean, to: Sheet, icon: ReactNode, title: string, why: string][] = [
    [all || nobody, { kind: 'hire' }, <Hat trade="helper" />, say('Add your workers', 'कामगार जोडा', 'मज़दूर जोड़ें'), say('Name and trade, for attendance', 'नाव आणि काम, हजेरीसाठी', 'नाम और काम, हाज़िरी के लिए')],
    [money && (all || (Object.keys(USUAL_RATE) as Trade[]).every((k) => rates[k] === USUAL_RATE[k])), { kind: 'rates' }, <Icon name="roll" />, say('Set day rates', 'रोजचा दर ठरवा', 'रोज़ की दर तय करें'), say('Wages are worked out from these', 'यावरून मजुरी काढली जाते', 'इनसे मज़दूरी निकलती है')],
    [money && (all || !ops.bankOf(state)), { kind: 'bank' }, <Icon name="rupee" />, say('Money in the bank', 'बँकेतील शिल्लक', 'बैंक में पैसे'), say('To warn you before cash runs short', 'पैसे कमी पडण्याआधी कळेल', 'पैसे कम पड़ने से पहले पता चलेगा')],
  ]
  const list = (
    <ul className="setup">
      {steps.filter(([show]) => show).map(([, to, icon, title, why]) => <li key={to.kind}><button onClick={() => open(to)}><i>{icon}</i><span><b>{title}</b>{why}</span><Icon name="next" /></button></li>)}
    </ul>
  )
  return all ? list : <section className="card next"><header><h2>{say('Next steps', 'पुढची पायरी', 'अगले कदम')}</h2></header>{list}</section>
}
