// Activity log with selective undo, role/language switcher, WhatsApp summary, and JSON/CSV data tools.
import { useEffect, useState } from 'react'
import { TODAY } from '../domain/data'
import { dailySummaryText, downloadFile, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson } from '../services/dataio'
import { Icon, type IconName } from '../components/Icon'
import { useT } from '../services/i18n'
import * as ops from '../domain/ops'
import { Confirm, useApp, type Sheet } from '../app/shared'
import { time } from './helpers'
import { call, explain } from '../services/cloud'
import { say } from '../services/words'

export function Preview({ title, next, cta }: { title: string; next: ops.State; cta: string }) {
  return (
    <>
      <h2>{title}</h2>
      <p className="soft">{say('Review what changes across all sites and cash before confirming.', 'निश्चित करण्यापूर्वी सर्व साईट आणि पैशांवरील बदल तपासा.', 'पुष्टि से पहले सभी साइट और पैसों का असर देखें।')}</p>
      <Confirm next={next}>{cta}</Confirm>
    </>
  )
}

export function Report() {
  const { state, open, undo, clear, role, roleSite, me, money } = useApp()
  const t = useT()
  const [sure, setSure] = useState(false)
  const [pendingUndo, setPendingUndo] = useState<string | null>(null)
  const isOwner = role === 'owner'
  const isSup = role === 'supervisor'
  const site = isSup ? roleSite : undefined
  const attendance: Sheet = isSup && me.sites.length === 1 ? { kind: 'attendance', site: roleSite } : { kind: 'who' }
  type Row = [icon: IconName, title: string, to: Sheet, officeOnly?: boolean]
  const groups: [string, Row[]][] = [
    [say('People', 'माणसे', 'लोग'), [
      ['roll', t('Attendance'), attendance],
      ['person', say('Need more people', 'जास्त माणसे हवीत', 'ज़्यादा लोग चाहिए'), { kind: 'need', site }],
      ['plus', say('New worker', 'नवीन कामगार', 'नया मज़दूर'), { kind: 'hire' }, true],
      ['phone', say('Call the workers', 'कामगारांना फोन', 'मज़दूरों को कॉल'), { kind: 'calls' }, true],
    ]],
    [t('Sites'), [
      ['pause', say('Work stopped', 'काम थांबले', 'काम रुका'), { kind: 'stop', site }],
      ['pin', say('New site', 'नवीन साईट', 'नई साइट'), { kind: 'start' }, true],
      ['calendar', say('Add a date', 'तारीख जोडा', 'तारीख जोड़ें'), { kind: 'date' }],
    ]],
    [say('Material', 'साहित्य', 'सामान'), [
      ['check', say('Material arrived', 'साहित्य आले', 'सामान आया'), { kind: 'buy', site }],
      ['truck', say('Delivery date', 'डिलिव्हरी तारीख', 'डिलीवरी तारीख'), { kind: 'late' }],
    ]],
    [t('Money'), [
      ['rupee', say('Money spent', 'पैसे खर्च झाले', 'पैसे खर्च हुए'), { kind: 'expense', site }],
      ['plus', say('New bill', 'नवीन बिल', 'नया बिल'), { kind: 'bill' }, true],
      ['calendar', say('Bill paid or delayed', 'बिल दिले किंवा पुढे ढकलले', 'बिल चुकाया या टला'), { kind: 'payment' }, true],
    ]],
    [say('Share and download', 'शेअर आणि डाउनलोड', 'शेयर और डाउनलोड'), [
      ['go', t('DailySummary'), { kind: 'summary' }],
      ['rise', say('Reports and data', 'रिपोर्ट आणि डेटा', 'रिपोर्ट और डेटा'), { kind: 'data' }, true],
      ['chat', say('WhatsApp practice', 'WhatsApp सराव', 'WhatsApp अभ्यास'), { kind: 'whatsapp' }],
    ]],
  ]
  // A supervisor sees their own changes here. The office sees everyone's.
  const log = isSup ? state.filter((a) => a.own) : state
  return (
    <>
      <h2>{t('WhatToDo')}</h2>
      {groups.map(([name, rows]) => (
        <section className="reportgroup" key={name}>
          <h3>{name}</h3>
          <ul className="reportgrid">
            {rows.filter(([, , , officeOnly]) => !(officeOnly && isSup)).map(([icon, title, to]) => (
              <li key={to.kind}><button onClick={() => open(to)}><i><Icon name={icon} /></i>{title}</button></li>
            ))}
          </ul>
        </section>
      ))}
      {log.length > 0 && (
        <section className="log">
          <h3>{isSup ? say('You changed today', 'तुमचे आजचे बदल', 'आपके आज के बदलाव') : t('ChangedToday')}</h3>
          <ol>
            {[...log].reverse().map((a) => {
              const deps = ops.dependents(state, a.id)
              const confirming = pendingUndo === a.id
              return (
                <li key={a.id} className="logitem">
                  <div className="logrow">
                    <span>{a.label}<small>{a.by}, {time(a.at)}</small>{a.lost && <small className="bad">{a.lost}</small>}</span>
                    {money && ops.actionCost(a) > 0 && <b>{ops.rupees(ops.actionCost(a))}</b>}
                    <button className="undobtn" onClick={() => {
                      if (deps.length && !confirming) { setPendingUndo(a.id); return }
                      undo(a.id); setPendingUndo(null)
                    }}>{confirming ? say('Undo anyway', 'तरीही मागे घ्या', 'फिर भी वापस लें') : t('Undo')}</button>
                  </div>
                  {confirming && deps.length > 0 && <p className="bad logwarn">{say(`${deps.length} later ${deps.length === 1 ? 'change depends' : 'changes depend'} on this and will be marked uncounted.`, `यावर पुढील ${deps.length} बदल अवलंबून आहेत आणि ते रद्द होतील.`, `अगले ${deps.length} बदलाव इस पर निर्भर हैं और हट जाएँगे.`)} <button className="textbtn" onClick={() => setPendingUndo(null)}>{say('Keep', 'ठेवा', 'रखें')}</button></p>}
                </li>
              )
            })}
          </ol>
          {isOwner && (
            <div className="resetbox">
              {!sure ? <button className="btn quiet" onClick={() => setSure(true)}>{t('StartDayAgain')}</button> : (
                <div className="pinbox">
                  <p>This takes back all {state.length} of today's changes, for everyone.</p>
                  <div className="pair">
                    <button className="btn quiet" onClick={() => setSure(false)}>Keep them</button>
                    <button className="btn danger" onClick={clear}>Take them back</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  )
}

export function SummarySheet() {
  const { state, role, me, close } = useApp()
  const t = useT()
  const [copied, setCopied] = useState(false)
  const text = dailySummaryText(state, role === 'supervisor' ? me.sites : undefined)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const share = async () => {
    try { await navigator.share({ title: 'Nirmaan Daily Summary', text }) } catch { /* cancelled */ }
  }

  return (
    <>
      <h2 className="phototitle">{t('DailySummary')}</h2>
      <div className="photosheet">
        <p className="photosub">Ready to paste into WhatsApp or email</p>
        <pre className="summarybox">{text}</pre>
        <div className={canShare ? 'pair' : ''}>
          <button className="btn go" onClick={() => void copy()}>{copied ? t('Copied') : t('CopyWhatsApp')}</button>
          {canShare && <button className="btn quiet photosecondary" onClick={() => void share()}>{t('Share')}</button>}
        </div>
        <button className="textbtn lone" onClick={close}>{t('Done')}</button>
      </div>
    </>
  )
}

export function DataSheet() {
  const { state, role } = useApp()
  const t = useT()
  const [read, setRead] = useState<ReturnType<typeof validateScenarioJson> | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const onFile = async (file: File | undefined) => { setProblem(null); setFileName(file?.name ?? null); setRead(file ? validateScenarioJson(await file.text()) : null) }
  const replace = async () => {
    if (!read?.ok) return
    setBusy(true)
    try {
      // The records belong to the open day, whatever day the file was written on.
      const { today: _, now: __, ...records } = read.dataset
      await call('replace_records', { p_records: records })
      location.reload()
    } catch (e) { setProblem(explain(e)); setBusy(false) }
  }

  return (
    <>
      <h2>{say('Reports and data', 'रिपोर्ट आणि डेटा', 'रिपोर्ट और डेटा')}</h2>
      <section className="part">
        <h3>{say('Download', 'डाउनलोड', 'डाउनलोड')}</h3>
        <div className="exportgrid">
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-attendance-${TODAY}.csv`, exportAttendanceCsv(state))}>{t('Attendance')}</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-payroll-${TODAY}.csv`, exportPayrollCsv(state))}>{say('Wages', 'मजुरी', 'मज़दूरी')}</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-changes-${TODAY}.csv`, exportLogCsv(state))}>{say("Today's changes", 'आजचे बदल', 'आज के बदलाव')}</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-backup-${TODAY}.json`, exportScenarioJson(state), 'application/json')}>{say('Full backup', 'संपूर्ण बॅकअप', 'पूरा बैकअप')}</button>
        </div>
      </section>
      {role === 'owner' && (
        <section className="part">
          <h3>{say('Load records from a file', 'फाईलमधून डेटा लोड करा', 'फ़ाइल से डेटा लोड करें')}</h3>
          <p className="soft">{say('Replaces every site, worker and payment with what is in the file.', 'सर्व साईट, कामगार आणि देयके फाईलमधील डेटाने बदलतील.', 'सभी साइट, मज़दूर और भुगतान फ़ाइल से बदल जाएँगे।')}</p>
          <label className="uploadzone">
            <Icon name="plus" />
            <span><b>{fileName ?? say('Choose a records file', 'डेटा फाईल निवडा', 'डेटा फ़ाइल चुनें')}</b><small>{fileName ? say('Tap to choose another', 'दुसरी निवडण्यासाठी दाबा', 'दूसरी चुनने के लिए दबाएँ') : say('A backup or a JSON file', 'बॅकअप किंवा JSON फाईल', 'बैकअप या JSON फ़ाइल')}</small></span>
            <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.currentTarget.files?.[0])} />
          </label>
          {read && !read.ok && <ul className="errlist">{read.errors.map((e) => <li key={e} className="bad">{e}</li>)}</ul>}
          {read?.ok && (
            <div className="pinbox">
              <p>{say(`The file has ${read.summary}. Loading it replaces the records everyone sees now, and clears today's changes. Download a full backup first.`, `फाईलमध्ये ${read.summary} आहेत. हे लोड केल्यास सर्व डेटा बदलेल. आधी बॅकअप घ्या.`, `फ़ाइल में ${read.summary} हैं। लोड करने पर सबके लिए डेटा बदल जाएगा। पहले बैकअप डाउनलोड करें।`)}</p>
              <button className="btn danger" disabled={busy} onClick={() => void replace()}>{busy ? say('Loading…', 'लोड सुरू…', 'लोड हो रहा है…') : say('Replace the records', 'डेटा बदला', 'डेटा बदलें')}</button>
            </div>
          )}
          {problem && <p className="bad" role="alert">{problem}</p>}
          <button className="textbtn lone" onClick={() => downloadFile('nirmaan-example.json', templateScenarioJson(), 'application/json')}>{say('Download an example file', 'नमुना फाईल डाउनलोड करा', 'नमूना फ़ाइल डाउनलोड करें')}</button>
        </section>
      )}
      <HistorySection />
    </>
  )
}

interface DaySnap { date: string; headcount: number; wages: number; spentToday: number; changes: number }
function readHistory(companyId: string): DaySnap[] {
  try {
    const raw = localStorage.getItem(`nirmaan-history-${companyId}`)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) return parsed.filter((d): d is DaySnap => !!d && typeof d.date === 'string')
  } catch { /* ignore private window / bad JSON */ }
  return []
}
function upsertHistory(companyId: string, snap: DaySnap): DaySnap[] {
  const next = [snap, ...readHistory(companyId).filter((d) => d.date !== snap.date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30)
  try { localStorage.setItem(`nirmaan-history-${companyId}`, JSON.stringify(next)) } catch { /* ignore quota */ }
  return next
}

interface ClosedDay { day: string; closedAt: string; headcount: number; spent: number | null; bank: number | null }

function HistorySection() {
  const { state, company, money } = useApp()
  const sites = ops.sites(state)
  const totalIn = sites.reduce((n, s) => n + ops.headcount(state, s.id), 0) + ops.headcount(state, 'camp')
  const totalWages = sites.reduce((n, s) => n + ops.wagesAt(state, s.id), 0) + ops.wagesAt(state, 'camp')
  const totalSpent = sites.reduce((n, s) => n + ops.project(state, s.id).today, 0)
  const todaySnap: DaySnap = { date: TODAY, headcount: totalIn, wages: totalWages, spentToday: totalSpent, changes: state.length }
  const [days, setDays] = useState<DaySnap[]>(() => [todaySnap, ...readHistory(company.id).filter((d) => d.date !== TODAY)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30))
  const [closed, setClosed] = useState<ClosedDay[]>([])
  useEffect(() => {
    setDays(upsertHistory(company.id, { date: TODAY, headcount: totalIn, wages: totalWages, spentToday: totalSpent, changes: state.length }))
  }, [company.id, totalIn, totalWages, totalSpent, state.length])
  useEffect(() => {
    let active = true
    // Use server-closed days when the optional RPC migration is applied.
    call<ClosedDay[]>('get_closed_days', { p_limit: 14 })
      .then((rows) => { if (active && Array.isArray(rows)) setClosed(rows) })
      .catch(() => { /* migration not deployed yet; keep local daily snapshots */ })
    return () => { active = false }
  }, [company.id])
  const pastMonths = sites.flatMap((s) => (s.history ?? []).map((m) => ({ site: s.name, ...m }))).sort((a, b) => b.month.localeCompare(a.month))
  return (
    <section className="part">
      <h3>{say('History & past records', 'मागील दिवसांचा इतिहास', 'पिछले दिनों का रिकॉर्ड')}</h3>
      <ul className="list">
        {days.slice(0, 7).map((d) => (
          <li key={d.date}><div>
            <span className="main"><b>{d.date === TODAY ? say('Today', 'आज', 'आज') : d.date}</b><span>{d.headcount} {say('workers in', 'कामगार हजर', 'मज़दूर हाज़िर')} · {d.changes} {say('changes', 'बदल', 'बदलाव')}</span></span>
            {money && <span className="end">{ops.rupees(d.spentToday)}<em>{say('Wages', 'मजुरी', 'मज़दूरी')} {ops.rupees(d.wages)}</em></span>}
          </div></li>
        ))}
      </ul>
      {closed.length > 0 && (
        <details className="how">
          <summary>{say(`Closed days synced (${closed.length})`, `बंद केलेले दिवस (${closed.length})`, `बंद किए गए दिन (${closed.length})`)}</summary>
          <ul className="list">
            {closed.map((c) => (
              <li key={c.day}><div>
                <span className="main"><b>{c.day}</b><span>{c.headcount} {say('workers in', 'कामगार हजर', 'मज़दूर हाज़िर')}</span></span>
                {money && c.spent !== null && <span className="end">{ops.rupees(c.spent)}{c.bank !== null && <em>{say('Bank', 'बँक', 'बैंक')} {ops.rupees(c.bank)}</em>}</span>}
              </div></li>
            ))}
          </ul>
        </details>
      )}
      {pastMonths.length > 0 && (
        <details className="how">
          <summary>{say(`Past months (${pastMonths.length})`, `मागील महिने (${pastMonths.length})`, `पिछले महीने (${pastMonths.length})`)}</summary>
          <ul className="list">
            {pastMonths.slice(0, 12).map((m) => (
              <li key={m.site + m.month}><div>
                <span className="main"><b>{m.site} · {m.month}</b><span>{m.built}% {say('built', 'पूर्ण', 'पूरा')} · {m.what}</span></span>
                {money && <span className="end">{ops.rupees(m.spent)}</span>}
              </div></li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
