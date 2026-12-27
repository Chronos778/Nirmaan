import { useMemo, useState } from 'react'
import { TODAY, type SiteId } from '../domain/data'
import { useT } from '../services/i18n'
import { calendar, chartScale, groupOf, monthRange, withTrucksGrouped, type CalEvent, type Group } from '../domain/events'
import { addDays, addMonths, monthGrid, weekday } from '../domain/dates'
import { dayName, longDate, monthName, monthOnly, monthShort, phrase, say, shortDate } from '../services/words'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Plate, useApp, useSites, type Sheet } from '../app/shared'

const FILTERS: [Group | 'all', string][] = [['all', 'All'], ['projects', 'Projects'], ['money', 'Money'], ['trucks', 'Trucks'], ['other', 'Holidays, notes']]

export const eventSheet = (e: CalEvent): Sheet | null =>
  e.kind === 'finish' || e.kind === 'late' ? { kind: 'progress', site: e.site! }
    : e.kind === 'stage' ? { kind: 'place', place: e.site! }
      : e.kind === 'truck' ? { kind: 'stock', site: e.site!, item: e.item! }
        : e.key === 'wages' ? { kind: 'cash' }
          : e.payment ? { kind: 'payment', id: e.payment } : null

/** What a supervisor's calendar holds: their own sites, holidays and dates for everyone. No money. */
const forSites = (e: CalEvent, sites: SiteId[]) => (e.site ? sites.includes(e.site) && !e.payment : e.kind === 'holiday' || e.kind === 'note')

export function Calendar() {
  const [view, setView] = useState<'month' | 'projects'>('month')
  const { state, open, money, me } = useApp()
  const t = useT()
  const events = useMemo(() => calendar(state).filter((e) => money || forSites(e, me.sites)), [state, money, me])
  return (
    <div className="paper calendar">
      <div className="calbar">
        <div className="segment" role="group" aria-label="View">
          <button aria-pressed={view === 'month'} onClick={() => setView('month')}>{t('Month')}</button>
          <button aria-pressed={view === 'projects'} onClick={() => setView('projects')}>{t('Projects')}</button>
        </div>
        <button className="onsea" onClick={() => open({ kind: 'date' })}><Icon name="plus" />{t('AddDate')}</button>
      </div>
      {view === 'month' ? <Month events={events} /> : <Projects events={events} />}
    </div>
  )
}

function Month({ events }: { events: CalEvent[] }) {
  const { open, money } = useApp()
  const t = useT()
  const [month, setMonth] = useState(TODAY.slice(0, 7))
  const [day, setDay] = useState<string | null>(null)
  const [filter, setFilter] = useState<Group | 'all'>('all')
  const [next7, setNext7] = useState(false)
  const { first, last } = monthRange(events)
  const weekEnd = addDays(TODAY, 7)
  const shown = events.filter((e) => (filter === 'all' || groupOf(e.kind) === filter) && (!next7 || (e.date >= TODAY && e.date <= weekEnd)))
  const byDay = new Map<string, CalEvent[]>()
  for (const e of shown) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])
  const go = (m: string) => { setMonth(m); setDay(null); setNext7(false) }
  const listed = withTrucksGrouped(shown.filter((e) => (day ? e.date === day : next7 || e.date.startsWith(month))))
  // Every Saturday is payday, so the month list says it once.
  const later = day ? listed : listed.filter((e) => !(e.kind === 'wages' && e.key !== 'wages' && filter !== 'money'))
  return (
    <div className="monthview">
      <div>
      <div className="monthbar">
        <button className="round" aria-label="Previous month" disabled={month <= first} onClick={() => go(addMonths(month, -1))}><Icon name="back" /></button>
        <div className="monthhead">
          <h2 aria-live="polite">{monthName(month)}</h2>
          {month !== TODAY.slice(0, 7) && (
            <button className="monthjump" onClick={() => { setMonth(TODAY.slice(0, 7)); setDay(TODAY); setNext7(false) }}>
              {month > TODAY.slice(0, 7) && <Icon name="back" />}
              <span>{say(`Back to today, ${shortDate(TODAY)}`, `आजकडे परत, ${shortDate(TODAY)}`, `आज पर लौटें, ${shortDate(TODAY)}`)}</span>
              {month < TODAY.slice(0, 7) && <Icon name="next" />}
            </button>
          )}
        </div>
        <button className="round" aria-label="Next month" disabled={month >= last} onClick={() => go(addMonths(month, 1))}><Icon name="next" /></button>
      </div>
      <div className="weekdays" aria-hidden="true">{monthGrid(month).slice(0, 7).map((d) => <span key={d}>{dayName(d)}</span>)}</div>
      <div className="month">
        {monthGrid(month).map((d) => {
          const list = byDay.get(d) ?? []
          const inside = d.startsWith(month)
          const groups = [...new Set(list.map((e) => (e.kind === 'late' ? 'late' : e.kind === 'finish' ? 'finish' : groupOf(e.kind))))]
          const cls = [!inside && 'outside', d === TODAY && 'today', d === day && 'picked', d < TODAY && 'past',
            (weekday(d) === 6 || list.some((e) => e.kind === 'holiday')) && 'off', groups.includes('finish') && 'handover'].filter(Boolean).join(' ')
          return (
            <button key={d} className={cls} disabled={!inside} aria-pressed={d === day}
              aria-label={`${longDate(d)}${list.length ? `, ${list.map((e) => e.title).join(', ')}` : ''}`} onClick={() => setDay(d === day ? null : d)}>
              <b>{Number(d.slice(8))}</b>
              <span>{inside && groups.filter((g) => g !== 'finish').slice(0, 4).map((g) => <i key={g} className={`mark ${g}`} />)}</span>
            </button>
          )
        })}
      </div>
      <div className="calfilter" role="group" aria-label="Show">
        <button aria-pressed={next7} onClick={() => { setNext7(!next7); setMonth(TODAY.slice(0, 7)); setDay(null) }}>{t('Next7Days')}</button>
        {FILTERS.filter(([f]) => money || f !== 'money').map(([f, label]) => <button key={f} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f !== 'all' && <i className={`mark ${f}`} />}{f === 'all' ? t('All') : f === 'projects' ? t('Projects') : f === 'money' ? t('Money') : f === 'trucks' ? say("Trucks", 'गाड्या', 'गाड़ियां') : f === 'other' ? say("Holidays, notes", 'सुट्ट्या, नोंदी', 'छुट्टी, नोट') : label}</button>)}
      </div>
      </div>
      <section className="agenda">
        <header><h3>{day ? longDate(day) : next7 ? t('Next7Days') : say(`Important in ${monthOnly(month)}`, `${monthOnly(month)} मधील महत्त्वाचे`, `${monthOnly(month)} में ज़रूरी`)}</h3>{(day || next7) && <button className="textbtn" onClick={() => { setDay(null); setNext7(false) }}>{t('WholeMonth')}</button>}</header>
        {later.length ? <ul>{later.map((e) => <EventRow key={e.key} e={e} />)}</ul>
          : <p className="empty">{say(`Nothing ${day ? 'on this day' : next7 ? 'in the next 7 days' : 'this month'}.`, 'काही नाही.', 'कुछ नहीं।')} {day && <button className="textbtn" onClick={() => open({ kind: 'date', date: day })}>{t('AddDate')}</button>}</p>}
        {!day && filter === 'all' && <p className="hint">{say('Wages are paid every Saturday. Sundays are off.', 'मजुरी दर शनिवारी. रविवारी सुट्टी.', 'मज़दूरी हर शनिवार। रविवार को छुट्टी।')}</p>}
      </section>
    </div>
  )
}

export function EventRow({ e }: { e: CalEvent }) {
  const { open } = useApp()
  const to = eventSheet(e)
  const body = (
    <>
      <span className={`day ${e.kind === 'finish' ? 'handover' : ''}`}>{dayName(e.date)}<b>{Number(e.date.slice(8))}</b></span>
      <span className="main"><b>{phrase(e.title)}</b><span className={e.kind === 'late' ? 'bad' : e.kind === 'income' ? 'ok' : ''}>{phrase(e.sub)}</span></span>
      <i className={`mark ${e.kind === 'late' ? 'late' : e.kind === 'finish' ? 'finish' : groupOf(e.kind)}`} />
    </>
  )
  return <li>{to ? <button onClick={() => open(to)}>{body}</button> : <div>{body}</div>}</li>
}

/** Which project finishes when, soonest first, on one shared line of months. */
function Projects({ events }: { events: CalEvent[] }) {
  const { state, open } = useApp()
  const t = useT()
  const sites = useSites()
  const { months, at } = chartScale(events)
  const rows = sites.map((s) => ({ s, f: ops.finishDate(state, s.id), p: ops.project(state, s.id) })).sort((a, b) => a.f.planned.localeCompare(b.f.planned))
  const late = rows.filter((r) => (r.f.late ?? 0) > 0).length
  return (
    <>
      <p className="hint lead">{!rows.length ? say("Add a site to see when it should finish.", 'कधी पूर्ण होईल ते पाहण्यासाठी साईट जोडा.', 'कब पूरी होगी देखने के लिए साइट जोड़ें।') : late ? say(`${late} of ${rows.length} projects are heading past their handover date.`, `${rows.length} पैकी ${late} प्रकल्पांना ताब्याच्या तारखेपेक्षा उशीर होईल.`, `${rows.length} में से ${late} प्रोजेक्ट सौंपने की तारीख से लेट होंगे।`) : say("Every project is on course for its handover date.", 'सर्व प्रकल्प वेळेवर पूर्ण होतील.', 'सभी प्रोजेक्ट समय पर पूरे होंगे।')}</p>
      <div className="gscale above" aria-hidden="true">{months.map((m, i) => (i === 0 || (i > 1 && i % 2 === 1) ? <span key={m} style={{ left: `${at(`${m}-01`)}%` }}>{i === 0 ? say("Now", 'आता', 'अभी') : monthShort(m)}</span> : null))}</div>
      <ul className="gantt">
        {rows.map(({ s, f, p }) => {
          const next = s.stages.find(([d]) => d >= TODAY)
          const slip = (f.late ?? 0) > 0
          return (
            <li key={s.id}>
              <button onClick={() => open({ kind: 'progress', site: s.id })}>
                <span className="gtop"><Plate site={s.id} /><b>{f.finished ? phrase('Finished') : shortDate(f.planned, true)}</b></span>
                <span className="gline">
                  <i className="plan" style={{ width: `${at(f.planned)}%` }} />
                  {slip && <i className="slip" style={{ left: `${at(f.planned)}%`, width: `${at(f.likely!) - at(f.planned)}%` }} />}
                  {s.stages.filter(([d]) => d > TODAY).map(([d, what]) => <i key={d} className="step" title={`${what}, ${shortDate(d)}`} style={{ left: `${at(d)}%` }} />)}
                  <i className="flagpin" style={{ left: `${at(f.planned)}%` }} />
                </span>
                <span className={slip ? 'bad' : 'ok'}>{f.finished ? say("All work done", 'सर्व काम पूर्ण', 'सारा काम पूरा') : !f.likely ? say("No progress recorded yet", 'अजून प्रगतीची नोंद नाही', 'अभी प्रगति दर्ज नहीं') : slip ? say(`${f.late} days late at this pace, around ${shortDate(f.likely, true)}`, `या गतीने ${f.late} दिवस उशीर, साधारण ${shortDate(f.likely, true)}`, `इस गति से ${f.late} दिन देरी, लगभग ${shortDate(f.likely, true)}`) : say("On time at this pace", 'या गतीने वेळेवर', 'इस गति से समय पर')}</span>
                <span className="soft">{p.done}% {say('built', 'पूर्ण', 'पूरा')}{next && `. ${say("Next", 'पुढे', 'आगे')}: ${next[1]}, ${next[0] === TODAY ? t('Today').toLowerCase() : shortDate(next[0])}`}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="gscale" aria-hidden="true">{months.map((m, i) => (i === 0 || (i > 1 && i % 2 === 1) ? <span key={m} style={{ left: `${at(`${m}-01`)}%` }}>{i === 0 ? say("Now", 'आता', 'अभी') : monthShort(m)}</span> : null))}</div>
      <ul className="glegend"><li><i className="k plan" />{say('Until handover', 'ताब्यापर्यंत', 'सौंपने तक')}</li><li><i className="k slip" />{say('Likely delay', 'संभाव्य उशीर', 'संभावित देरी')}</li><li><i className="k step" />{say('Stage', 'टप्पा', 'चरण')}</li></ul>
      <details className="how">
        <summary>{say('How finish dates are worked out', 'तारखा कशा काढल्या', 'तारीखें कैसे निकलीं')}</summary>
        <p>The handover date is the one agreed with the client. The likely date assumes the remaining work goes at the pace achieved so far, compared with the plan. It moves whenever progress is updated.</p>
      </details>
    </>
  )
}

/** The next two weeks, for the home screen. */
export const comingSoon = (state: ops.State, only?: SiteId[]) =>
  withTrucksGrouped(calendar(state).filter((e) => !only || forSites(e, only)).filter((e) => e.date >= TODAY && e.date <= addDays(TODAY, 14) && e.kind !== 'late')).slice(0, 14)
