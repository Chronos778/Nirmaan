// Activity log with selective undo, role/language switcher, WhatsApp summary, and JSON/CSV data tools.
import { useState } from 'react'
import { TODAY } from '../data'
import { dailySummaryText, downloadFile, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson } from '../dataio'
import { Icon, type IconName } from '../Icon'
import { useT } from '../i18n'
import * as ops from '../ops'
import { Confirm, useApp, type Sheet } from '../shared'
import { time } from './helpers'
import { call, explain } from '../cloud'
import { say } from '../words'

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
