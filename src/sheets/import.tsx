// Adding many workers at once from a spreadsheet.
import { useState } from 'react'
import { TRADE_NAME } from '../data'
import { planImport, TEMPLATE, type ImportPlan } from '../csv'
import { downloadFile } from '../dataio'
import { Icon } from '../Icon'
import * as ops from '../ops'
import { cap, useApp } from '../shared'
import { say } from '../words'

export function ImportWorkers() {
  const { state, act } = useApp()
  const [file, setFile] = useState('')
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const read = async (f: File | undefined) => {
    if (!f) return
    setFile(f.name)
    setPlan(f.size > 200_000 ? { add: [], skipped: [], error: 'That file is too large.' } : planImport(state, await f.text()))
  }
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
          <button className="btn go" onClick={() => act(ops.withImport(state, plan!.add))}>{say(`Add ${n} ${n === 1 ? 'worker' : 'workers'}`, `${n} कामगार जोडा`, `${n} मज़दूर जोड़ें`)}</button>
        </>
      )}
    </>
  )
}
