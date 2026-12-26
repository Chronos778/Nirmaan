// Activity log with selective undo, role/language switcher, WhatsApp summary, and JSON/CSV data tools.
import { useState } from 'react'
import { TODAY } from '../data'
import { dailySummaryText, downloadFile, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson } from '../dataio'
import { Icon } from '../Icon'
import { useLang, useT } from '../i18n'
import { botWords } from '../whatsapp'
import * as ops from '../ops'
import { Confirm, useApp, type Sheet } from '../shared'
import { time } from './helpers'
import { call, explain } from '../cloud'

export function Preview({ title, next, cta }: { title: string; next: ops.State; cta: string }) {
  return (
    <>
      <h2>{title}</h2>
      <p className="soft">Review what changes across all sites and cash before confirming.</p>
      <Confirm next={next}>{cta}</Confirm>
    </>
  )
}

export function Report() {
  const { state, open, undo, clear, role, roleSite, me, money } = useApp()
  const t = useT(), bot = botWords(useLang())
  const [sure, setSure] = useState(false)
  const [pendingUndo, setPendingUndo] = useState<string | null>(null)
  const isOwner = role === 'owner'
  const isSup = role === 'supervisor'
  const rows: [Sheet, string, string][] = [
    [isSup && me.sites.length === 1 ? { kind: 'attendance', site: roleSite } : { kind: 'who' }, "Workers didn't come", 'Mark attendance for a site'],
    [{ kind: 'need', site: isSup ? roleSite : undefined }, 'A site needs more people', 'Or fewer than planned'],
    [{ kind: 'stop', site: isSup ? roleSite : undefined }, 'Work stopped at a site', 'Rain, an accident, no power or an inspection'],
    ...(!isSup ? [[{ kind: 'hire' }, 'New worker joined', 'Add them to a site or the camp'] as [Sheet, string, string]] : []),
    ...(!isSup ? [[{ kind: 'start' }, 'A new site started', 'With its people, material and budget'] as [Sheet, string, string]] : []),
    [{ kind: 'late' }, 'A delivery date changed', 'Later or earlier than planned'],
    [{ kind: 'buy', site: isSup ? roleSite : undefined }, 'Material arrived', 'Bought today or sent by a supplier'],
    [{ kind: 'expense', site: isSup ? roleSite : undefined }, 'Money was spent', 'Transport, repair, tools and more'],
    ...(!isSup ? [[{ kind: 'bill' }, 'A new bill or payment', 'To pay later, or coming from a client'] as [Sheet, string, string]] : []),
    ...(!isSup ? [[{ kind: 'payment' }, 'A payment date changed', 'Or mark a bill paid / received'] as [Sheet, string, string]] : []),
    [{ kind: 'date' }, 'Add an important date', 'Inspection, visit, meeting or deadline'],
    [{ kind: 'summary' }, 'Daily summary', 'Copy or share on WhatsApp'],
    [{ kind: 'whatsapp' }, bot.title, bot.practice],
    ...(!isSup ? [[{ kind: 'data' }, 'Reports and data', 'Attendance, wages and backups to download'] as [Sheet, string, string]] : []),
  ]
  // A supervisor sees their own changes here. The office sees everyone's.
  const log = isSup ? state.filter((a) => a.own) : state
  return (
    <>
      <h2>{t('WhatChanged')}</h2>
      <ul className="reportgrid">
        {rows.map(([to, title, sub]) => (
          <li key={title}>
            <button onClick={() => open(to)}>
              <b>{title}</b>
              <span>{sub}</span>
            </button>
          </li>
        ))}
      </ul>
      {log.length > 0 && (
        <section className="log">
          <h3>{isSup ? 'You changed today' : t('ChangedToday')}</h3>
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
                    }}>{confirming ? 'Undo anyway' : 'Undo'}</button>
                  </div>
                  {confirming && deps.length > 0 && <p className="bad logwarn">{deps.length} later {deps.length === 1 ? 'change depends' : 'changes depend'} on this and will be marked uncounted. <button className="textbtn" onClick={() => setPendingUndo(null)}>Keep</button></p>}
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
      <h2>Reports and data</h2>
      <section className="part">
        <h3>Download</h3>
        <div className="exportgrid">
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-attendance-${TODAY}.csv`, exportAttendanceCsv(state))}>Attendance</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-payroll-${TODAY}.csv`, exportPayrollCsv(state))}>Wages</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-changes-${TODAY}.csv`, exportLogCsv(state))}>Today's changes</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-backup-${TODAY}.json`, exportScenarioJson(state), 'application/json')}>Full backup</button>
        </div>
      </section>
      {role === 'owner' && (
        <section className="part">
          <h3>Load records from a file</h3>
          <p className="soft">Replaces every site, worker and payment with what is in the file.</p>
          <label className="uploadzone">
            <Icon name="plus" />
            <span><b>{fileName ?? 'Choose a records file'}</b><small>{fileName ? 'Tap to choose another' : 'A backup or a JSON file'}</small></span>
            <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.currentTarget.files?.[0])} />
          </label>
          {read && !read.ok && <ul className="errlist">{read.errors.map((e) => <li key={e} className="bad">{e}</li>)}</ul>}
          {read?.ok && (
            <div className="pinbox">
              <p>The file has {read.summary}. Loading it replaces the records everyone sees now, and clears today's changes. Download a full backup first.</p>
              <button className="btn danger" disabled={busy} onClick={() => void replace()}>{busy ? 'Loading…' : 'Replace the records'}</button>
            </div>
          )}
          {problem && <p className="bad" role="alert">{problem}</p>}
          <button className="textbtn lone" onClick={() => downloadFile('nirmaan-example.json', templateScenarioJson(), 'application/json')}>Download an example file</button>
        </section>
      )}
    </>
  )
}
