// One person's month: the days they came, half days and days away. The office can tap an earlier day to correct it.
import { useCallback, useEffect, useState } from 'react'
import { TODAY, type DayRoll, type Worker } from '../domain/data'
import { call, explain } from '../services/cloud'
import * as ops from '../domain/ops'
import { useApp } from '../app/shared'
import { useLang } from '../services/i18n'
import { say } from '../services/words'

type Status = DayRoll['rows'][number]['status']
const pad = (n: number) => String(n).padStart(2, '0')

export function WorkerCalendar({ worker }: { worker: Worker }) {
  const { state, role } = useApp()
  const office = role !== 'supervisor'
  const lang = useLang()
  const locale = `${lang}-IN`
  const [month, setMonth] = useState(TODAY.slice(0, 7))
  const [days, setDays] = useState<Record<string, Status> | null>(null)
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState('')

  const load = useCallback(async () => {
    try {
      const rows = await call<{ day: string; id: string; status: Status }[]>('get_attendance_month', { p_month: `${month}-01` })
      setDays(Object.fromEntries(rows.filter((r) => r.id === String(worker.id)).map((r) => [r.day, r.status])))
      setProblem('')
    } catch (e) { setDays({}); setProblem(explain(e)) }
  }, [month, worker.id])
  useEffect(() => { setDays(null); setPicked(''); void load() }, [load])

  const [y, m] = month.split('-').map(Number)
  const step = (by: number) => { const d = new Date(Date.UTC(y, m - 1 + by, 1)); setMonth(`${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`) }
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7 // weeks start on Monday
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const names: Record<Status, string> = { full: say('Full day', 'पूर्ण दिवस', 'पूरा दिन'), half: say('Half day', 'अर्धा दिवस', 'आधा दिन'), absent: say('Absent', 'गैरहजर', 'गैरहाज़िर') }
  // Today isn't filed until the day closes, so it comes from today's marks.
  const all: Record<string, Status> = { ...days, [TODAY]: ops.statusOf(state, worker) }
  const inMonth = Object.entries(all).filter(([d]) => d.startsWith(month))
  const count = (s: Status) => inMonth.filter(([, v]) => v === s).length
  const long = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })

  const mark = async (status: Status) => {
    try { await call('mark_attendance', { p_day: picked, p_worker: String(worker.id), p_status: status }); setPicked(''); await load() }
    catch (e) { setProblem(explain(e)) }
  }

  return (
    <section className="part wcal">
      <h3>{say('Attendance calendar', 'हजेरी दिनदर्शिका', 'हाज़िरी कैलेंडर')}</h3>
      <div className="wcal-head">
        <button type="button" aria-label={say('Earlier month', 'आधीचा महिना', 'पिछला महीना')} onClick={() => step(-1)}>‹</button>
        <b>{new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <button type="button" aria-label={say('Later month', 'पुढचा महिना', 'अगला महीना')} disabled={month >= TODAY.slice(0, 7)} onClick={() => step(1)}>›</button>
      </div>
      <div className="wcal-grid">
        {Array.from({ length: 7 }, (_, i) => <span key={`w${i}`} className="wcal-dow">{new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(locale, { weekday: 'narrow', timeZone: 'UTC' })}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} />)}
        {Array.from({ length }, (_, i) => {
          const d = `${month}-${pad(i + 1)}`, s = all[d]
          return (
            <button key={d} type="button" className={`wcal-day ${s ?? ''} ${d === TODAY ? 'today' : ''} ${d === picked ? 'picked' : ''}`} disabled={!office || d >= TODAY}
              aria-label={`${long(d)}: ${s ? names[s] : say('not recorded', 'नोंद नाही', 'दर्ज नहीं')}`} onClick={() => setPicked(d === picked ? '' : d)}>
              {i + 1}{s && <small aria-hidden="true">{s === 'full' ? '✓' : s === 'half' ? '½' : '✕'}</small>}
            </button>
          )
        })}
      </div>
      <p className="wcal-key">
        <span className="full">✓ {names.full} {count('full')}</span><span className="half">½ {names.half} {count('half')}</span><span className="absent">✕ {names.absent} {count('absent')}</span>
      </p>
      {picked && (
        <div className="wcal-fix">
          <span>{long(picked)}</span>
          {(Object.keys(names) as Status[]).map((s) => <button key={s} type="button" aria-pressed={all[picked] === s} onClick={() => void mark(s)}>{names[s]}</button>)}
        </div>
      )}
      {problem ? <p className="bad" role="alert">{problem}</p> : !days ? <p className="soft">{say('Loading…', 'लोड होत आहे…', 'लोड हो रहा है…')}</p>
        : office && <p className="soft">{say('Tap an earlier date to mark or correct it.', 'नोंद करण्यासाठी आधीची तारीख दाबा.', 'दर्ज करने के लिए पिछली तारीख दबाएँ।')}</p>}
    </section>
  )
}
