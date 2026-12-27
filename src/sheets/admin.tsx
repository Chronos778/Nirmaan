// The office's corrections: change or remove a site or a worker.
import { cleanPhone } from '../app/reach'
import { useState } from 'react'
import { TODAY, TRADES, TRADE_NAME, type SiteId, type Trade } from '../domain/data'
import { addDays } from '../domain/dates'
import * as ops from '../domain/ops'
import { lastDate } from '../domain/settle'
import { cap, Stepper, TradePick, useApp } from '../app/shared'
import { say } from '../services/words'
import { Digits } from './helpers'

export function EditSite({ site }: { site: SiteId }) {
  const { state, act, money } = useApp()
  const s = ops.site(state, site)
  const now = Object.fromEntries(TRADES.map((t) => {
    // What the site needs today, or the plan while work is stopped.
    const more = state.reduce((n, a) => (a.editSite?.id === site && a.editSite.need ? 0 : n + (a.need?.site === site && a.need.trade === t ? a.need.more : 0)), 0)
    return [t, Math.max(0, s.need[t] + more)]
  })) as Record<Trade, number>
  const [name, setName] = useState(s.name)
  const [project, setProject] = useState(s.project)
  const [finish, setFinish] = useState(s.finish)
  const [budget, setBudget] = useState(s.budget)
  const [need, setNeed] = useState(now)
  const [sure, setSure] = useState(false)
  const title = name.trim() && cap(name.trim())
  const change = {
    ...(title !== s.name && { name: title }),
    ...(project.trim() !== s.project && { project: project.trim() }),
    ...(finish !== s.finish && { finish }),
    ...(money && budget !== s.budget && { budget }),
    ...(TRADES.some((t) => need[t] !== now[t]) && { need }),
  }
  const problem = title.length < 2 ? say('Enter a name', 'नाव लिहा', 'नाम लिखें')
    : ops.sites(state).some((x) => x.id !== site && x.name.toLowerCase() === title.toLowerCase()) ? say('That name is already used', 'हे नाव आधीच वापरले आहे', 'यह नाम पहले से है')
    : money && !budget ? say('Enter the budget', 'बजेट लिहा', 'बजट लिखें')
    : finish !== s.finish && !(finish > TODAY && finish <= lastDate()) ? say('Pick a later handover date', 'पुढची तारीख निवडा', 'आगे की तारीख चुनें')
    : !Object.keys(change).length ? say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं') : null
  return (
    <>
      <h2>{say(`Edit ${s.name}`, `${s.name} बदला`, `${s.name} बदलें`)}</h2>
      <label className="field"><span>{say('Name', 'नाव', 'नाम')}</span><input id="edit-site-name" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>{say('What is being built', 'काय बांधले जात आहे', 'क्या बन रहा है')}</span><input id="edit-site-project" value={project} maxLength={80} onChange={(e) => setProject(e.target.value)} autoComplete="off" /></label>
      {money && <Digits big id="edit-site-budget" label={say('Budget in rupees', 'बजेट (रुपये)', 'बजट (रुपये)')} value={budget} set={setBudget} />}
      <label className="field"><span>{say('Handover date', 'ताबा तारीख', 'सौंपने की तारीख')}</span><input id="edit-site-finish" type="date" min={addDays(TODAY, 1)} max={lastDate()} value={finish} onChange={(e) => setFinish(e.target.value)} /></label>
      <section className="part steppers">
        <h3>{say('People needed', 'किती माणसे हवीत', 'कितने लोग चाहिए')}</h3>
        {TRADES.map((t) => <Stepper key={t} label={cap(TRADE_NAME[t][1])} value={need[t]} set={(n) => setNeed({ ...need, [t]: n })} min={0} max={60} />)}
      </section>
      <button className="btn go" disabled={!!problem} onClick={() => act(ops.withSiteEdit(state, site, change))}>{problem ?? say('Save changes', 'बदल जतन करा', 'बदलाव सहेजें')}</button>
      <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => (sure ? act(ops.withSiteClosed(state, site)) : setSure(true))}>
        {sure ? say(`Tap again to remove ${s.name}. Its people go to the labour camp.`, `${s.name} काढण्यासाठी पुन्हा दाबा. कामगार कॅम्पमध्ये जातील.`, `${s.name} हटाने के लिए फिर दबाएँ. मज़दूर कैंप में जाएँगे.`) : say('Remove this site', 'ही साईट काढा', 'यह साइट हटाएँ')}
      </button>
    </>
  )
}

export function EditWorker({ id }: { id: number }) {
  const { state, act } = useApp()
  const w = ops.person(state, id)
  const [name, setName] = useState(w.name)
  const [trade, setTrade] = useState<Trade>(w.trade)
  const [phone, setPhone] = useState(w.phone ?? '')
  const [rate, setRate] = useState(w.rate ?? 0)
  const badRate = !!rate && (rate < 100 || rate > 10000)
  const [sure, setSure] = useState(false)
  const next = name.trim(), number = cleanPhone(phone), badPhone = !!phone.trim() && !number
  const change = { ...(next !== w.name && { name: next }), ...(trade !== w.trade && { trade }), ...(number !== (w.phone ?? '') && !badPhone && { phone: number }), ...(rate !== (w.rate ?? 0) && !badRate && { rate }) }
  const ok = next.length > 1 && !badPhone && !badRate && !!Object.keys(change).length
  return (
    <>
      <h2>{say(`Edit ${w.name}`, `${w.name} बदला`, `${w.name} बदलें`)}</h2>
      <label className="field"><span>{say('Name', 'नाव', 'नाम')}</span><input id="edit-worker-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>{say('Phone number (optional)', 'फोन नंबर (ऐच्छिक)', 'फ़ोन नंबर (वैकल्पिक)')}</span><input id="edit-worker-phone" type="tel" inputMode="tel" value={phone} maxLength={20} placeholder="+91 98765 43210" onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></label>
      {badPhone && <p className="bad">{say('Enter a valid phone number (7–20 digits).', 'वैध फोन नंबर भरा.', 'सही फ़ोन नंबर भरें।')}</p>}
      <TradePick value={trade} set={setTrade} />
      <Digits id="edit-worker-rate" label={say('Own day rate (₹). Leave empty to use the trade rate.', 'स्वतःचा दिवसाचा दर (₹). रिकामे ठेवल्यास कामाचा दर.', 'अपनी दिहाड़ी (₹)। खाली छोड़ें तो काम की दर।')} value={rate} set={setRate} most={5} />
      {badRate && <p className="bad">{say('Between 100 and 10,000.', '100 ते 10,000 दरम्यान.', '100 से 10,000 के बीच।')}</p>}
      <button className="btn go" disabled={!ok} onClick={() => act(ops.withWorkerEdit(state, id, change))}>{ok ? say('Save changes', 'बदल जतन करा', 'बदलाव सहेजें') : badPhone ? say('Check the phone number', 'फोन नंबर तपासा', 'फ़ोन नंबर जाँचें') : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</button>
      <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => (sure ? act(ops.withWorkerRemoved(state, id)) : setSure(true))}>
        {sure ? say(`Tap again to remove ${w.name}. No wages will be paid to them.`, `${w.name} काढण्यासाठी पुन्हा दाबा. मजुरी दिली जाणार नाही.`, `${w.name} हटाने के लिए फिर दबाएँ. मज़दूरी नहीं मिलेगी.`) : say('Added by mistake? Remove', 'चुकून जोडले? काढा', 'गलती से जोड़ा? हटाएँ')}
      </button>
    </>
  )
}
