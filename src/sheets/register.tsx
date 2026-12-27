// Who was there on any earlier day. The office can correct it or fill in a day nobody recorded.
import { useCallback, useEffect, useState } from 'react'
import { TODAY, TRADE_NAME, type DayRoll } from '../domain/data'
import { call, explain } from '../services/cloud'
import { downloadFile } from '../services/dataio'
import { addDays } from '../domain/dates'
import * as ops from '../domain/ops'
import { cap, useApp } from '../app/shared'
import { say } from '../services/words'

type Row = DayRoll['rows'][number] & { fixedBy?: string; unmarked?: boolean }
type Status = Row['status']
const cell = (v: string | number) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`

export function Register() {
  const { state, role, me } = useApp()
  const office = role !== 'supervisor'
  const [day, setDay] = useState(addDays(TODAY, -1))
  const [rows, setRows] = useState<Row[] | null>(null)
  const [problem, setProblem] = useState('')
  const load = useCallback(async () => {
    setProblem('')
    try { setRows(await call<Row[]>('get_attendance', { p_day: day })) }
    catch (e) { setRows([]); setProblem(explain(e)) }
  }, [day])
  useEffect(() => { setRows(null); void load() }, [load])

  const mark = async (id: string, status: Status) => {
    try { await call('mark_attendance', { p_day: day, p_worker: id, p_status: status }); await load() }
    catch (e) { setProblem(explain(e)) }
  }
  const month = async () => {
    try {
      const all = await call<(Row & { day: string })[]>('get_attendance_month', { p_month: day })
      const lines = [['Date', 'Name', 'Trade', 'Site', 'Attendance', 'Overtime hours'], ...all.map((r) => [r.day, r.name, r.trade, placeName(r.site), r.status, r.ot])]
      downloadFile(`nirmaan-attendance-${day.slice(0, 7)}.csv`, '\uFEFF' + lines.map((l) => l.map(cell).join(',')).join('\n'))
    } catch (e) { setProblem(explain(e)) }
  }
  const placeName = (id: string) => (id === 'camp' ? say('Labour camp', 'कामगार कॅम्प', 'मज़दूर कैंप') : ops.site(state, id)?.name ?? id)

  // People on the books now who have nothing against this date, so the office can fill it in.
  const known = new Set(rows?.map((r) => r.id))
  const blank: Row[] = office && rows ? ops.everyone(state).filter((w) => !known.has(String(w.id)))
    .map((w) => ({ id: String(w.id), name: w.name, trade: w.trade, site: ops.whereIs(state, w), status: 'absent', ot: 0, unmarked: true })) : []
  const all = [...(rows ?? []), ...blank]
  const sites = [...new Set(all.map((r) => r.site))]
  const present = rows?.filter((r) => r.status !== 'absent').length ?? 0
  const names: Record<Status, string> = { full: say('Full', 'पूर्ण', 'पूरा'), half: say('Half', 'अर्धा', 'आधा'), absent: say('Absent', 'गैरहजर', 'गैरहाज़िर') }
  return (
    <>
      <h2>{say('Attendance register', 'हजेरी नोंदवही', 'हाज़िरी रजिस्टर')}</h2>
      <label className="field"><span>{say('Date', 'तारीख', 'तारीख')}</span><input id="register-day" type="date" value={day} max={addDays(TODAY, -1)} onChange={(e) => e.target.value && setDay(e.target.value)} /></label>
      {problem && <p className="bad" role="alert">{problem}</p>}
      {!rows ? <p className="soft">{say('Loading…', 'लोड होत आहे…', 'लोड हो रहा है…')}</p> : (
        <>
          <p className="soft">{rows.length ? say(`${present} of ${rows.length} came.`, `${rows.length} पैकी ${present} आले.`, `${rows.length} में से ${present} आए।`) : say('Nothing was recorded for this date.', 'या तारखेची नोंद नाही.', 'इस तारीख का कोई रिकॉर्ड नहीं।')}</p>
          {sites.map((s) => (
            <section className="part" key={s}>
              <h3>{placeName(s)}</h3>
              <div className="ledger">
                {all.filter((r) => r.site === s && (office || !r.unmarked)).map((r) => (
                  <p className="line register" key={r.id}>
                    <span>{r.name}<small>{[cap(TRADE_NAME[r.trade]?.[0] ?? r.trade), r.ot ? say(`${r.ot}h overtime`, `${r.ot} तास ओव्हरटाईम`, `${r.ot} घंटे ओवरटाइम`) : '', r.fixedBy ? say(`changed by ${r.fixedBy}`, `${r.fixedBy} यांनी बदलले`, `${r.fixedBy} ने बदला`) : '', r.unmarked ? say('not marked', 'नोंद नाही', 'दर्ज नहीं') : ''].filter(Boolean).join(' · ')}</small></span>
                    {office ? (
                      <select aria-label={`${r.name}, ${day}`} value={r.unmarked ? '' : r.status} onChange={(e) => void mark(r.id, e.target.value as Status)}>
                        {r.unmarked && <option value="" disabled>—</option>}
                        {(Object.keys(names) as Status[]).map((k) => <option key={k} value={k}>{names[k]}</option>)}
                      </select>
                    ) : <b className={r.status === 'absent' ? 'bad' : ''}>{names[r.status]}</b>}
                  </p>
                ))}
              </div>
            </section>
          ))}
          <button className="btn quiet wide" onClick={() => void month()}>{say('Download this whole month', 'पूर्ण महिना डाउनलोड करा', 'पूरा महीना डाउनलोड करें')}</button>
          {office && <p className="soft">{say(`Changes are recorded under your name, ${me.name}. A day in this unpaid week also changes Saturday's wages.`, `बदल ${me.name} यांच्या नावे नोंदवले जातात. या आठवड्यातील दिवस शनिवारची मजुरी बदलतो.`, `बदलाव ${me.name} के नाम से दर्ज होते हैं। इस हफ़्ते का दिन शनिवार की मज़दूरी बदलता है।`)}</p>}
        </>
      )}
    </>
  )
}
