// Adding many workers at once from a spreadsheet.
import { useState } from 'react'
import { TRADE_NAME, type PlaceId } from '../domain/data'
import { planImport, TEMPLATE, type ImportPlan } from '../services/csv'
import { downloadFile } from '../services/dataio'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { cap, useApp } from '../app/shared'
import { say } from '../services/words'

// The chosen file is kept while the person steps away to add a site, and dropped once it is imported.
let held: { file: string; text: string; chosen: Record<string, PlaceId> } | null = null

export function ImportWorkers() {
  const { state, act, open } = useApp()
  const [from, setFrom] = useState(held)
  const file = from?.file ?? ''
  const keep = (next: typeof held) => { held = next; setFrom(next) }
  const read = async (f: File | undefined) => {
    if (!f) return
    keep({ file: f.name, text: f.size > 200_000 ? '' : await f.text(), chosen: {} })
  }
  const plan: ImportPlan | null = !from ? null : from.text ? planImport(state, from.text, from.chosen) : { add: [], skipped: [], missing: [], error: 'That file is empty or too large.' }
  const put = (site: string, place: PlaceId) => from && keep({ ...from, chosen: { ...from.chosen, [site.toLowerCase()]: place } })
  const n = plan?.add.length ?? 0
  return (
    <>
      <h2>{say('Import workers', 'कामगार आयात करा', 'मज़दूर आयात करें')}</h2>
      <p className="soft">{say('A CSV file with the columns name, trade, site, phone and day rate. Only name and trade are needed. In Excel or Google Sheets, save or download as CSV.', 'name, trade, site, phone, day rate हे रकाने असलेली CSV फाईल. नाव आणि काम आवश्यक.', 'name, trade, site, phone, day rate कॉलम वाली CSV फ़ाइल। नाम और काम ज़रूरी हैं।')}</p>
      <button className="textbtn lone" onClick={() => downloadFile('nirmaan-workers.csv', TEMPLATE)}>{say('Download a blank example', 'नमुना फाईल डाउनलोड करा', 'नमूना फ़ाइल डाउनलोड करें')}</button>
      <label className="uploadzone">
        <Icon name="plus" />
        <span><b>{file || say('Choose a CSV file', 'CSV फाईल निवडा', 'CSV फ़ाइल चुनें')}</b></span>
        <input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e) => { void read(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} />
      </label>
      {plan?.error && <p className="bad" role="alert">{plan.error}</p>}
      {plan?.missing.map((m) => (
        <div className="pinbox" key={m.site}>
          <p><b>{say(`"${m.site}" is not one of your sites.`, `"${m.site}" ही तुमची साईट नाही.`, `"${m.site}" आपकी साइट नहीं है।`)}</b> {say(`${m.rows} ${m.rows === 1 ? 'worker is' : 'workers are'} waiting.`, `${m.rows} कामगार थांबले आहेत.`, `${m.rows} मज़दूर रुके हैं।`)}</p>
          <button className="btn go" onClick={() => open({ kind: 'start', name: m.site })}>{say(`Add ${m.site} as a new site`, `${m.site} नवीन साईट म्हणून जोडा`, `${m.site} को नई साइट जोड़ें`)}</button>
          <label className="field"><span>{say('Or put them somewhere you already have', 'किंवा आधीच्या ठिकाणी ठेवा', 'या पहले से मौजूद जगह पर रखें')}</span>
            <select value="" onChange={(e) => e.target.value && put(m.site, e.target.value)}>
              <option value="">{say('Choose…', 'निवडा…', 'चुनें…')}</option>
              <option value="camp">{say('Labour camp', 'कामगार कॅम्प', 'मज़दूर कैंप')}</option>
              {ops.working(state).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
      ))}
      {!!plan?.skipped.length && (
        <>
          <h3>{say(`${plan.skipped.length} left out`, `${plan.skipped.length} वगळले`, `${plan.skipped.length} छोड़े गए`)}</h3>
          <ul className="ledger">{plan.skipped.map((s) => <li key={s.line} className="bad">{say('Line', 'ओळ', 'लाइन')} {s.line}: {s.why}</li>)}</ul>
        </>
      )}
      {n > 0 && (
        <>
          <h3>{say(`${n} to add`, `${n} जोडायचे`, `${n} जुड़ेंगे`)}</h3>
          <div className="ledger">{plan!.add.map((w, i) => (
            <p className="line" key={i}><span>{w.name}<small>{[cap(TRADE_NAME[w.trade][0]), w.place === 'camp' ? say('Camp', 'कॅम्प', 'कैंप') : ops.site(state, w.place).name, w.phone].filter(Boolean).join(' · ')}</small></span><b>{ops.rupees(w.rate ?? ops.ratesOf(state)[w.trade])}</b></p>
          ))}</div>
          <button className="btn go" onClick={() => { held = null; act(ops.withImport(state, plan!.add), !!plan!.missing.length); if (plan!.missing.length) setFrom(held = from) }}>{say(`Add ${n} ${n === 1 ? 'worker' : 'workers'}`, `${n} कामगार जोडा`, `${n} मज़दूर जोड़ें`)}</button>
        </>
      )}
    </>
  )
}
