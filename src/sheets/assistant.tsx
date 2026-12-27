// The voice assistant: say or type one thing, see what it will do, then confirm. Nothing happens before the confirm.
import { useEffect, useState } from 'react'
import { known, plan, spoken, type Plan } from '../voice/assistant'
import { TODAY, type Worker } from '../domain/data'
import { longDate } from '../domain/dates'
import { server } from '../services/cloud'
import { useLang, type Lang } from '../services/i18n'
import { Icon } from '../components/Icon'
import { useMic } from '../voice/mic'
import { quick } from '../voice/quick'
import { browserHears, hear } from '../voice/speech'
import * as ops from '../domain/ops'
import { Pick, useApp, useSites } from '../app/shared'
import { say } from '../services/words'
import { listenTrouble } from './say'
import './money.css'
import './assistant.css'

/** The calling program on this laptop. A published copy of the app never looks for it. */
const CALLER = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:8792/calls' : null

export function Assistant() {
  const shown = useLang()
  const app = useApp()
  const { state, money, role, open } = app
  const sites = useSites()
  const where = { state, sites, money, office: role !== 'supervisor' }
  const [said, setSaid] = useState<Record<string, unknown> | null>(null)
  const [done, setDone] = useState('')
  const [typed, setTyped] = useState('')
  const [asking, setAsking] = useState(false)
  const [trouble, setTrouble] = useState('')
  // After the listener fails on a recording, the browser turns speech into words instead.
  const [plain, setPlain] = useState(false)
  const [hearing, setHearing] = useState(false)

  async function understand(input: { audio: string } | { text: string }) {
    setTrouble(''); setSaid(null); setDone('')
    try {
      const got = await server<Record<string, unknown>>('assistant', { ...input, data: known(where), today: `${TODAY} (${longDate(TODAY)})`, lang: shown })
      setSaid(got)
    } catch (e) {
      // The words are enough for the everyday commands, with no listener at all.
      const raw = 'text' in input ? quick(input.text, known(where), shown) : null
      if (raw) return setSaid({ ...raw, backup: true })
      setTrouble(listenTrouble(e))
      if ('audio' in input && browserHears) setPlain(true)
    }
  }
  const listen = async () => {
    setTrouble(''); setSaid(null); setDone(''); setHearing(true)
    try {
      const text = await hear(shown)
      setTyped(text)
      await understand({ text })
    } catch { setTrouble(say("I didn't catch that. Say it again, or type it.", 'ऐकू आले नाही. पुन्हा सांगा किंवा लिहा.', 'सुनाई नहीं दिया। फिर बोलें या लिखें।')) }
    setHearing(false)
  }
  const mic = useMic((audio) => understand({ audio }), (why) => setTrouble(listenTrouble(why === 'mic' ? 'mic' : null)))
  const send = async () => {
    const text = typed.trim()
    if (!text || asking) return
    setAsking(true)
    await understand({ text })
    setTyped(''); setAsking(false)
  }

  // Worked out again on every screen update, so what is shown is what would happen now.
  const got: Plan | null = said && plan(said, where)
  const busy = asking || hearing || mic.step === 'starting' || mic.step === 'reading'
  const forget = () => setSaid(null)
  const finish = (text: string) => { setSaid(null); setDone(text) }
  /** Several changes at once are saved one after another. The sheet stays open to say so. */
  const save = (next: ops.State) => {
    const made = next.slice(state.length)
    made.forEach((_, i) => app.act(next.slice(0, state.length + i + 1), true))
    finish(made.length === 1 ? made[0].label : `${made.length} ${say('changes saved', 'बदल जतन झाले', 'बदलाव सेव हुए')}`)
  }

  return (
    <>
      <h2>{say('Ask Nirmaan', 'निर्माणला सांगा', 'निर्माण से कहें')}</h2>
      <button type="button" className={`scan say talk ${mic.step === 'listening' ? 'on' : ''}`} disabled={busy} onClick={() => { setTrouble(''); setDone(''); if (plain) void listen(); else mic.toggle() }}>
        <Icon name="mic" />
        {hearing ? say('Speak now…', 'आता बोला…', 'अब बोलें…')
          : mic.step === 'listening' ? say('Listening… tap when done', 'ऐकत आहे… झाल्यावर दाबा', 'सुन रहे हैं… हो जाए तो दबाएँ')
          : busy ? say('Understanding…', 'समजून घेत आहे…', 'समझ रहे हैं…')
            : say('Tap and speak', 'दाबा आणि बोला', 'दबाएँ और बोलें')}
      </button>
      <form className="typeask" onSubmit={(e) => { e.preventDefault(); void send() }}>
        <input id="ask-text" aria-label={say('Or type it', 'किंवा लिहा', 'या लिखें')} placeholder={say('Or type it here', 'किंवा इथे लिहा', 'या यहाँ लिखें')} maxLength={500} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        <button className="btn small" disabled={!typed.trim() || busy}>{say('Go', 'पाठवा', 'भेजें')}</button>
      </form>
      {trouble && <p className="scannote bad" role="alert">{trouble}</p>}
      {plain && !said && <p className="scannote">{say('Using the browser to hear you now. Tap the mic and say it again.', 'आता ब्राउझर ऐकत आहे. माइक दाबून पुन्हा सांगा.', 'अब ब्राउज़र सुन रहा है। माइक दबाकर फिर बोलें।')}</p>}
      {done && <p className="askdone" role="status"><Icon name="check" />{done}</p>}
      {!said && !done && !trouble && (
        <ul className="askhints">
          {['Tell everyone today is a holiday, heavy rain', 'All present in Virar except Nilesh', '40 bags of cement arrived at Boisar', 'Who is absent today?', 'Add a new site at Vasai, budget 80 lakh'].map((h) => <li key={h}>“{h}”</li>)}
        </ul>
      )}
      {said && got && (
        <section className="asked" aria-live="polite">
          {typeof said.heard === 'string' && <p className="soft">{say('You said', 'तुम्ही म्हणालात', 'आपने कहा')}: “{said.heard}”</p>}
          {said.backup === true && <p className="scannote bad">{say('The AI listener did not answer, so this was matched word by word. Check it carefully.', 'AI उत्तर देत नाही, म्हणून शब्द जुळवून समजले आहे. नीट तपासा.', 'AI जवाब नहीं दे रहा, इसलिए शब्द मिलाकर समझा है। ध्यान से जाँचें।')}</p>}
          {got.kind === 'sorry' && <p className="scannote bad">{got.why}</p>}
          {got.kind === 'change' && (
            <>
              <ul className="askwill">{got.next.slice(state.length).map((a) => <li key={a.label + a.stop?.site}>{a.label}</li>)}</ul>
              {got.notes.map((n) => <p className="scannote bad" key={n}>{n}</p>)}
              <AskConfirm many={got.next.length > state.length + 1} next={got.next} save={save} />
              <button type="button" className="btn quiet" onClick={forget}>{say('Cancel', 'रद्द करा', 'रद्द करें')}</button>
            </>
          )}
          {got.kind === 'sheet' && (
            <>
              <p>{got.say}</p>
              <button type="button" className="btn go" onClick={() => open(got.sheet)}>{say('Open it', 'उघडा', 'खोलें')}</button>
              <button type="button" className="btn quiet" onClick={forget}>{say('Cancel', 'रद्द करा', 'रद्द करें')}</button>
            </>
          )}
          {got.kind === 'answer' && (
            <>
              <ul className="askwill">{got.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              {got.sheet && <button type="button" className="btn quiet" onClick={() => open(got.sheet!)}>{say('Show me', 'दाखवा', 'दिखाएँ')}</button>}
            </>
          )}
          {got.kind === 'call' && <CallCard key={String(said.heard)} call={got} cancel={forget} saveStop={(next) => next.slice(state.length).forEach((_, i) => app.act(next.slice(0, state.length + i + 1), true))} />}
          {said.more === true && <p className="scannote">{say('I did the first thing only. Say the next one after this.', 'फक्त पहिली गोष्ट घेतली. पुढची नंतर सांगा.', 'सिर्फ़ पहली बात ली है। अगली इसके बाद कहें।')}</p>}
        </section>
      )}
    </>
  )
}

/** The consequences, then the one button that saves. */
function AskConfirm({ next, save, many }: { next: ops.State; save: (next: ops.State) => void; many?: boolean }) {
  const { state, money } = useApp()
  const list = ops.consequences(state, next, money)
  return (
    <div className="confirm">
      {list.length > 0 && <ul>{list.map((c) => <li key={c.text} className={c.bad ? 'worse' : 'fine'}>{c.text}</li>)}</ul>}
      <button type="button" className="btn go" onClick={() => save(next)}>{many ? say('Yes, do all of this', 'होय, हे सर्व करा', 'हाँ, यह सब करें') : say('Yes, do it', 'होय, करा', 'हाँ, करें')}</button>
    </div>
  )
}

type Told = { answer: string; told: string }
type Real = { phones: number[]; calls: Record<number, Told> }

/** An announcement by phone: the exact words, who hears them, and a second tap before any phone rings. */
function CallCard({ call, cancel, saveStop }: { call: Extract<Plan, { kind: 'call' }>; cancel: () => void; saveStop: (next: ops.State) => void }) {
  const { state, money, company } = useApp()
  const [message, setMessage] = useState(call.message)
  const [lang, setLang] = useState<Lang>(call.lang)
  const [stopToo, setStopToo] = useState(true)
  const [real, setReal] = useState<Real | null>(null)
  const [step, setStep] = useState<'ready' | 'sure' | 'calling' | 'sent' | 'failed'>('ready')
  const [rung, setRung] = useState<Worker[]>([])
  const told = `said ${Date.now().toString(36)}`
  const [mark] = useState(told)

  useEffect(() => {
    if (!CALLER) return
    let on = true
    const ask = () => fetch(CALLER).then((r) => r.json()).then((r: Real) => { if (on) setReal(r) }, () => { if (on) setReal(null) })
    void ask()
    const timer = setInterval(ask, 2000)
    return () => { on = false; clearInterval(timer) }
  }, [])

  const ring = call.people.filter((w) => real?.phones.includes(w.id))
  const stops = call.stop?.slice(state.length).length ?? 0
  const go = async () => {
    setStep('calling')
    if (call.stop && stopToo) saveStop(call.stop)
    setRung(ring)
    if (!CALLER || !ring.length) return setStep('sent')
    try {
      const text = spoken(lang, company.name, message.trim())
      const r = await fetch(CALLER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang, people: ring.map((w) => ({ id: w.id, text, told: mark })) }) })
      if (!r.ok) throw new Error()
      setReal(await r.json())
      setStep('sent')
    } catch { setStep('failed') }
  }
  const status = (w: Worker) => {
    const c = real?.calls[w.id]
    return !c || c.told !== mark ? say('Already on another call', 'दुसऱ्या फोनवर', 'दूसरी कॉल पर')
      : c.answer === 'calling' ? say('Calling…', 'फोन सुरू…', 'कॉल जारी…')
        : c.answer === 'coming' ? say('Heard it', 'ऐकले', 'सुन लिया')
          : c.answer === 'cannot' ? say('Pressed 2', '2 दाबले', '2 दबाया')
            : c.answer === 'silent' ? say('Pressed nothing', 'बटण दाबले नाही', 'बटन नहीं दबाया')
              : say('No answer', 'फोन उचलला नाही', 'फ़ोन नहीं उठाया')
  }

  if (step === 'sent' || step === 'failed') {
    return (
      <>
        {call.stop && stopToo && <p className="askdone"><Icon name="check" />{say(`Work marked stopped at ${stops} sites`, `${stops} साईटवर काम बंद नोंदवले`, `${stops} साइट पर काम बंद दर्ज हुआ`)}</p>}
        {step === 'failed' && <p className="scannote bad" role="alert">{say("The real calls didn't start. Check the calling program on this laptop.", 'खरे फोन सुरू झाले नाहीत. या लॅपटॉपवरील प्रोग्रॅम तपासा.', 'असली कॉल शुरू नहीं हुए। इस लैपटॉप का प्रोग्राम जांचें।')}</p>}
        {step === 'sent' && <p className="askdone"><Icon name="check" />{rung.length ? say(`Calling ${rung.length} real phones`, `${rung.length} खऱ्या फोनवर कॉल`, `${rung.length} असली फ़ोन पर कॉल`) : say('Practice only. No phone rang.', 'फक्त सराव. फोन वाजला नाही.', 'सिर्फ़ अभ्यास। कोई फ़ोन नहीं बजा।')}</p>}
        {step === 'sent' && rung.length > 0 && <ul className="askwill">{rung.map((w) => <li key={w.id}>{w.name}: {status(w)}</li>)}</ul>}
      </>
    )
  }
  return (
    <>
      <h3>{say(`Call ${call.people.length} ${call.people.length === 1 ? 'worker' : 'workers'}?`, `${call.people.length} कामगारांना फोन करायचा?`, `${call.people.length} मज़दूरों को कॉल करें?`)}</h3>
      <Pick label={say('Call language', 'फोनची भाषा', 'कॉल की भाषा')} value={lang} set={setLang} options={[['hi', 'हिंदी'], ['mr', 'मराठी'], ['en', 'English']]} />
      <label className="field"><span>{say('They will hear this. Change any word.', 'त्यांना हे ऐकू येईल. हवे ते बदला.', 'उन्हें यह सुनाई देगा। कोई भी शब्द बदलें।')}</span><textarea id="ask-message" lang={lang} rows={3} maxLength={420} value={message} onChange={(e) => { setMessage(e.target.value); setStep('ready') }} /></label>
      {call.people.length <= 6 && <p className="soft">{call.people.map((w) => w.name).join(', ')}</p>}
      <p className="soft">{ring.length
        ? say(`Real phones will ring for: ${ring.map((w) => w.name).join(', ')}. The other ${call.people.length - ring.length} are practice.`, `खरे फोन: ${ring.map((w) => w.name).join(', ')}. बाकी ${call.people.length - ring.length} सराव.`, `असली फ़ोन: ${ring.map((w) => w.name).join(', ')}। बाकी ${call.people.length - ring.length} अभ्यास।`)
        : say('Practice only. No phone will ring from here.', 'फक्त सराव. इथून कोणताही फोन वाजणार नाही.', 'सिर्फ़ अभ्यास। यहाँ से कोई फ़ोन नहीं बजेगा।')}</p>
      {call.stop && (
        <label className="stoptoo"><input type="checkbox" checked={stopToo} onChange={(e) => setStopToo(e.target.checked)} />{say(`Also mark work stopped today at ${stops} sites`, `${stops} साईटवर आज काम बंद नोंदवा`, `${stops} साइट पर आज काम बंद दर्ज करें`)}</label>
      )}
      {call.stop && stopToo && <div className="confirm"><ul>{ops.consequences(state, call.stop, money).slice(0, 6).map((c) => <li key={c.text} className={c.bad ? 'worse' : 'fine'}>{c.text}</li>)}</ul></div>}
      <button type="button" className="btn go" disabled={step === 'calling' || message.trim().length < 4} onClick={() => (step === 'sure' ? void go() : setStep('sure'))}>
        {step === 'sure' ? say('Tap again to call now', 'आता फोन करण्यासाठी पुन्हा दाबा', 'अभी कॉल करने के लिए फिर दबाएँ')
          : step === 'calling' ? say('Calling…', 'फोन सुरू…', 'कॉल जारी…')
            : say('Yes, call them', 'होय, फोन करा', 'हाँ, कॉल करें')}
      </button>
      <button type="button" className="btn quiet" onClick={cancel}>{say('Cancel', 'रद्द करा', 'रद्द करें')}</button>
    </>
  )
}
