// Activity log with selective undo, role/language switcher, WhatsApp summary, and JSON/CSV data tools.
import { useState } from 'react'
import { HAS_CUSTOM_DATA, LIVE_CLOCK, setLiveClock, TODAY } from '../data'
import type { Dataset } from '../data'
import { dailySummaryText, downloadFile, exportAttendanceCsv, exportLogCsv, exportPayrollCsv, exportScenarioJson, templateScenarioJson, validateScenarioJson } from '../dataio'
import { Icon } from '../Icon'
import { LANG_LABELS, setLang, useLang, useT, type Lang } from '../i18n'
import * as ops from '../ops'
import { setRole, setWho, shareRecords, verifyOwnerPin, type Role } from '../store'
import { Confirm, Pick, SitePick, useApp, type Sheet } from '../shared'
import { time } from './helpers'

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
  const { state, open, undo, clear, who, role, roleSite } = useApp()
  const t = useT()
  const lang = useLang()
  const [sure, setSure] = useState(false)
  const [pin, setPin] = useState('')
  const [pinErr, setPinErr] = useState('')
  const [pendingUndo, setPendingUndo] = useState<string | null>(null)
  const isOwner = role === 'owner'
  const isSup = role === 'supervisor'
  const rows: [Sheet, string, string][] = [
    [isSup ? { kind: 'attendance', site: roleSite } : { kind: 'who' }, "Workers didn't come", 'Mark attendance for a site'],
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
    ...(isOwner ? [[{ kind: 'data' }, 'Import or export data', 'CSV reports, backups & organiser scenarios'] as [Sheet, string, string]] : []),
  ]
  const tryClear = () => {
    if (!verifyOwnerPin(pin)) { setPinErr('Enter Owner PIN (default 1234).'); return }
    setPinErr('')
    clear()
  }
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
      {state.length > 0 && (
        <section className="log">
          <h3>{t('ChangedToday')}</h3>
          <ol>
            {[...state].reverse().map((a) => {
              const deps = ops.dependents(state, a.id)
              const confirming = pendingUndo === a.id
              return (
                <li key={a.id} className="logitem">
                  <div className="logrow">
                    <span>{a.label}<small>{a.by}, {time(a.at)}</small>{a.lost && <small className="bad">{a.lost}</small>}</span>
                    {ops.actionCost(a) > 0 && <b>{ops.rupees(ops.actionCost(a))}</b>}
                    {!isSup && (
                      <button className="undobtn" onClick={() => {
                        if (deps.length && !confirming) { setPendingUndo(a.id); return }
                        undo(a.id); setPendingUndo(null)
                      }}>{confirming ? 'Undo anyway' : 'Undo'}</button>
                    )}
                  </div>
                  {confirming && deps.length > 0 && <p className="bad logwarn">{deps.length} later {deps.length === 1 ? 'change depends' : 'changes depend'} on this and will be marked uncounted. <button className="textbtn" onClick={() => setPendingUndo(null)}>Keep</button></p>}
                </li>
              )
            })}
          </ol>
          {isOwner && (
            <div className="resetbox">
              {!sure ? (
                <button className="btn quiet" onClick={() => setSure(true)}>{t('StartDayAgain')}</button>
              ) : (
                <div className="pinbox">
                  <label className="field"><span>Owner PIN to remove all {state.length} changes</span><input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value); setPinErr('') }} placeholder="1234" autoComplete="off" /></label>
                  {pinErr && <p className="bad">{pinErr}</p>}
                  <div className="pair">
                    <button className="btn quiet" onClick={() => { setSure(false); setPin(''); setPinErr('') }}>Cancel</button>
                    <button className="btn" onClick={tryClear}>Confirm reset</button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}
      <section className="part rolebox">
        <h3>{t('ViewAccess')}</h3>
        <Pick label={t('Language')} value={lang} set={(l: Lang) => setLang(l)} options={(['en', 'mr', 'hi'] as Lang[]).map((l) => [l, LANG_LABELS[l]])} />
        <Pick label={t('Role')} value={role} set={(r: Role) => setRole(r, r === 'supervisor' ? roleSite : undefined)} options={[['owner', t('Owner')], ['manager', t('Manager')], ['supervisor', t('Supervisor')]]} />
        {role === 'supervisor' && <SitePick value={roleSite} set={(s) => setRole('supervisor', s)} />}
        <label className="field signed"><span>Your name, shown beside your changes</span><input id="who" value={who} maxLength={40} onChange={(e) => setWho(e.target.value)} autoComplete="off" /></label>
        {isOwner && (
          <div className="line">
            <span>Clock: {LIVE_CLOCK ? 'Live device time' : 'Demo (8:40 am)'}</span>
            <button className="textbtn" onClick={() => { setLiveClock(!LIVE_CLOCK); location.reload() }}>Switch to {LIVE_CLOCK ? 'demo' : 'live'}</button>
          </div>
        )}
      </section>
    </>
  )
}

export function SummarySheet() {
  const { state, role, roleSite, close } = useApp()
  const t = useT()
  const [copied, setCopied] = useState(false)
  const text = dailySummaryText(state, role === 'supervisor' ? roleSite : undefined)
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
  const { state } = useApp()
  const [summary, setSummary] = useState<string | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [pending, setPending] = useState<ReturnType<typeof validateScenarioJson> | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [pinErr, setPinErr] = useState('')

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setFileName(file.name)
    const text = await file.text()
    const res = validateScenarioJson(text)
    setPending(res)
    if (res.ok) { setSummary(res.summary); setErrors([]) }
    else { setSummary(null); setErrors(res.errors) }
  }

  const share = async (records: Dataset | null) => {
    if (!verifyOwnerPin(pin)) { setPinErr('Enter Owner PIN (default 1234).'); return }
    if (!await shareRecords(records)) setPinErr("Nothing changed. The laptop running the app didn't accept it. Check the connection and try again.")
  }

  return (
    <>
      <h2>Import & export data</h2>
      <p className="soft">Export reports for payroll/muster rolls, or load a custom JSON scenario (such as organiser data) without editing code.</p>
      <section className="part">
        <h3>Export reports</h3>
        <div className="exportgrid">
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-attendance-${TODAY}.csv`, exportAttendanceCsv(state))}>Attendance CSV</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-payroll-${TODAY}.csv`, exportPayrollCsv(state))}>Payroll CSV</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-changes-${TODAY}.csv`, exportLogCsv(state))}>Change log CSV</button>
          <button className="btn quiet" onClick={() => downloadFile(`nirmaan-backup-${TODAY}.json`, exportScenarioJson(state), 'application/json')}>Full JSON backup</button>
        </div>
        <button className="textbtn lone" onClick={() => downloadFile('nirmaan-template.json', templateScenarioJson(), 'application/json')}>Download starter JSON template</button>
      </section>
      <section className="part">
        <h3>Import scenario (JSON)</h3>
        <label className="uploadzone">
          <Icon name="plus" />
          <span><b>{fileName ?? 'Choose a JSON scenario file'}</b><small>{fileName ? 'Tap to replace file' : 'Sites, workers, stock & cash'}</small></span>
          <input type="file" accept=".json,application/json" onChange={(e) => void onFile(e.currentTarget.files?.[0])} />
        </label>
        {summary && <p className="note ok">Ready to import: {summary}.</p>}
        {errors.length > 0 && <ul className="errlist">{errors.map((e) => <li key={e} className="bad">{e}</li>)}</ul>}
        {(summary || HAS_CUSTOM_DATA) && (
          <div className="pinbox">
            <label className="field"><span>Owner PIN (default 1234)</span><input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => { setPin(e.target.value); setPinErr('') }} placeholder="1234" autoComplete="off" /></label>
            {pinErr && <p className="bad">{pinErr}</p>}
            <p className="soft">Every phone and the office switch to it. Changes made today stay on the list. To clear them, use "Start the day again".</p>
            {pending?.ok && <button className="btn go" onClick={() => void share(pending.dataset)}>Load imported scenario</button>}
            {HAS_CUSTOM_DATA && <button className="textbtn lone danger" onClick={() => void share(null)}>Restore default sample data</button>}
          </div>
        )}
      </section>
    </>
  )
}
