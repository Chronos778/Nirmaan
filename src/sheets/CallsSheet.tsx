import { useEffect, useState } from 'react'
import { TODAY, type SiteId } from '../domain/data'
import { callList, gaps, pretend, whichDay, type Answer, type Call, type Told } from '../services/calls'
import { useLang, type Lang } from '../services/i18n'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Face } from '../components/SitePhotos'
import { cap, Pick, useApp } from '../app/shared'
import { people, say, tradeWord } from '../services/words'
import './calls.css'

/** The calling program on this laptop. A published copy of the app never looks for it. */
const CALLER = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://127.0.0.1:8792/calls' : null
type Real = { phones: number[]; calls: Record<number, Told> }
const NONE: Real = { phones: [], calls: {} }

type SavedCalls = { day: string; calls: Record<number, Told & { at: number }> }
const storeKey = (companyId: string) => `nirmaan-calls-${companyId}-${TODAY}`
const loadSaved = (companyId: string): SavedCalls => {
  try {
    const raw = localStorage.getItem(storeKey(companyId))
    if (raw) {
      const parsed = JSON.parse(raw) as SavedCalls
      if (parsed?.day === TODAY && parsed.calls && typeof parsed.calls === 'object') return parsed
    }
  } catch { /* private window or corrupt entry */ }
  return { day: TODAY, calls: {} }
}
const persistSaved = (companyId: string, saved: SavedCalls) => {
  try { localStorage.setItem(storeKey(companyId), JSON.stringify(saved)) } catch { /* quota or private window */ }
}

const label = (a: Answer | undefined, off: boolean) => !a ? say('Not called', 'फोन केला नाही', 'कॉल नहीं हुआ') : ({
  calling: say('Calling…', 'फोन सुरू…', 'कॉल जारी…'),
  coming: off ? say('Told', 'कळवले', 'बता दिया') : say('Coming', 'येणार', 'आ रहे हैं'),
  cannot: say("Can't come", 'येऊ शकत नाही', 'नहीं आ सकते'),
  silent: say('Pressed nothing', 'बटण दाबले नाही', 'बटन नहीं दबाया'),
  missed: say('No answer', 'फोन उचलला नाही', 'फ़ोन नहीं उठाया'),
})[a]

export function CallsSheet() {
  const { state, act, company } = useApp()
  const shown = useLang()
  const [lang, setLang] = useState<Lang>(shown === 'en' ? 'hi' : shown)
  const [hour, setHour] = useState<'7' | '8' | '9'>('8')
  const [opened, setOpened] = useState<SiteId | null>(null)
  const [real, setReal] = useState<Real>(NONE)
  const [saved, setSaved] = useState<SavedCalls>(() => loadSaved(company.id))
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(Date.now)

  const list = callList(state, lang, Number(hour), company.name)
  const isReal = (id: number) => real.phones.includes(id)
  const told = (c: Call): Told | undefined => {
    if (isReal(c.worker.id) && real.calls[c.worker.id]) return real.calls[c.worker.id]
    const p = saved.calls[c.worker.id]
    return p && { told: p.told, answer: p.at > now ? 'calling' : p.answer }
  }
  /** A call that said another place or time doesn't count any more. */
  const answer = (c: Call) => { const t = told(c); return t?.told === c.told ? t.answer : undefined }
  const waiting = list.some((c) => answer(c) === 'calling')

  useEffect(() => {
    if (!CALLER) return
    let on = true
    const ask = () => fetch(CALLER).then((r) => r.json()).then((r: Real) => {
      if (!on) return
      setReal(r)
      // Cache confirmed real call replies so they remain visible after a reload or server restart.
      if (r?.calls && Object.keys(r.calls).length) {
        setSaved((prev) => {
          const nextCalls = { ...prev.calls }
          let changed = false
          for (const [k, v] of Object.entries(r.calls)) {
            const id = Number(k)
            if (v && v.answer !== 'calling' && (nextCalls[id]?.told !== v.told || nextCalls[id]?.answer !== v.answer)) {
              nextCalls[id] = { ...v, at: 0 }
              changed = true
            }
          }
          if (!changed) return prev
          const next = { day: TODAY, calls: nextCalls }
          persistSaved(company.id, next)
          return next
        })
      }
    }, () => { if (on) setReal(NONE) })
    ask()
    const timer = setInterval(ask, 2000)
    return () => { on = false; clearInterval(timer) }
  }, [company.id])
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer)
  }, [waiting])

  const due = list.filter((c) => { const a = answer(c); return !a || a === 'missed' || a === 'silent' })
  const again = list.some((c) => answer(c))
  const ringing = due.filter((c) => isReal(c.worker.id))
  const call = async () => {
    const start = Date.now()
    const nextCalls = { ...saved.calls }
    due.filter((c) => !isReal(c.worker.id)).forEach((c, i) => {
      // Someone who missed the first call picks up the second, so practice shows that too.
      const p = saved.calls[c.worker.id]?.told === c.told ? 'coming' : pretend(c.worker.id)
      nextCalls[c.worker.id] = { told: c.told, answer: c.off && p === 'cannot' ? 'coming' : p, at: start + 1200 + i * 60 }
    })
    const nextSaved = { day: TODAY, calls: nextCalls }
    setSaved(nextSaved)
    persistSaved(company.id, nextSaved)
    setNow(start)
    setFailed(false)
    if (!CALLER || !ringing.length) return
    try {
      const r = await fetch(CALLER, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lang, people: ringing.map((c) => ({ id: c.worker.id, text: c.text, told: c.told })) }),
      })
      if (!r.ok) throw new Error()
      setReal(await r.json())
    } catch { setFailed(true) }
  }

  const has = (...want: Answer[]) => list.filter((c) => { const a = answer(c); return a && want.includes(a) })
  const absentToMark = has('cannot').filter((c) => ops.isIn(state, c.worker)).map((c) => c.worker.id)
  const short = gaps(state, new Set(has('cannot').map((c) => c.worker.id)))
  const day = whichDay(shown)
  const example = ringing[0] ?? list[0]
  if (!list.length) return <><h2>{say(`Calls for work ${day}`, `${day} कामासाठी फोन`, `${day} काम के लिए कॉल`)}</h2><p className="soft">{say('Nobody has a site to go to yet.', 'अजून कोणालाही साईट दिलेली नाही.', 'अभी किसी को साइट नहीं मिली है।')}</p></>
  return (
    <>
      <h2>{say(`Calls for work ${day}`, `${day} कामासाठी फोन`, `${day} काम के लिए कॉल`)}</h2>
      <p className="soft">{say('An automatic call tells each worker where to come. They press 1 for yes or 2 for no.', 'प्रत्येक कामगाराला कुठे यायचे ते फोनवर सांगितले जाते. होसाठी 1, नाहीसाठी 2.', 'हर मज़दूर को कॉल पर बताया जाता है कि कहां आना है। हां के लिए 1, ना के लिए 2।')}</p>
      <div className="calls">
      <Pick label={say('Call language', 'फोनची भाषा', 'कॉल की भाषा')} value={lang} set={setLang} options={[['hi', 'हिंदी'], ['mr', 'मराठी'], ['en', 'English']]} />
      <Pick label={say('Work starts at', 'काम सुरू', 'काम शुरू')} value={hour} set={setHour} options={[['7', '7:00'], ['8', '8:00'], ['9', '9:00']]} />
      <figure className="callsays">
        <figcaption>{say(`What ${example.worker.name.split(' ')[0]} hears`, `${example.worker.name.split(' ')[0]} ला ऐकू येईल`, `${example.worker.name.split(' ')[0]} यह सुनेंगे`)}</figcaption>
        <blockquote lang={lang}>{example.text}</blockquote>
      </figure>

      <p className="callmode" role="status">
        {real.phones.some((id) => list.some((c) => c.worker.id === id))
          ? say(`Real calls go to: ${list.filter((c) => isReal(c.worker.id)).map((c) => c.worker.name).join(', ')}. Everyone else is practice, and their phones don't ring.`,
            `खरे फोन: ${list.filter((c) => isReal(c.worker.id)).map((c) => c.worker.name).join(', ')}. बाकी सर्व सराव आहे, त्यांचे फोन वाजणार नाहीत.`,
            `असली कॉल: ${list.filter((c) => isReal(c.worker.id)).map((c) => c.worker.name).join(', ')}। बाकी सब अभ्यास है, उनके फ़ोन नहीं बजेंगे।`)
          : say("Practice only. No phone rings, and the answers are made up.", 'फक्त सराव. कोणाचाही फोन वाजणार नाही आणि उत्तरे नमुन्याची आहेत.', 'सिर्फ़ अभ्यास। किसी का फ़ोन नहीं बजेगा और जवाब नमूने के हैं।')}
      </p>
      {failed && <p className="callmode bad" role="alert">{say("The real calls didn't start. Check the calling program on this laptop.", 'खरे फोन सुरू झाले नाहीत. या लॅपटॉपवरील प्रोग्रॅम तपासा.', 'असली कॉल शुरू नहीं हुए। इस लैपटॉप का प्रोग्राम जांचें।')}</p>}
      <button className="btn go" disabled={waiting || !due.length} onClick={call}>
        {waiting ? say('Calling…', 'फोन सुरू…', 'कॉल जारी…')
          : !due.length ? say('Everyone has answered', 'सर्वांनी उत्तर दिले', 'सबने जवाब दे दिया')
            : again ? say(`Call ${due.length} again`, `${due.length} जणांना पुन्हा फोन करा`, `${due.length} को फिर कॉल करें`)
              : say(`Call ${due.length} ${due.length === 1 ? 'worker' : 'workers'}`, `${due.length} कामगारांना फोन करा`, `${due.length} मज़दूरों को कॉल करें`)}
      </button>

      {again && <dl className="trio">
        <div><dt>{say('Coming', 'येणार', 'आ रहे हैं')}</dt><dd>{has('coming').length}</dd></div>
        <div><dt>{say("Can't come", 'येऊ शकत नाही', 'नहीं आ सकते')}</dt><dd>{has('cannot').length}</dd></div>
        <div><dt>{say('No answer', 'उत्तर नाही', 'जवाब नहीं')}</dt><dd>{has('missed', 'silent').length}</dd></div>
      </dl>}
      {absentToMark.length > 0 && (
        <button className="btn quiet" onClick={() => act(ops.withCallAbsent(state, absentToMark))}>
          {say(`Mark ${absentToMark.length} who can't come absent today`, `येऊ न शकणाऱ्या ${absentToMark.length} जणांना आज गैरहजर नोंदवा`, `नहीं आने वाले ${absentToMark.length} लोगों को आज गैरहाज़िर दर्ज करें`)}
        </button>
      )}
      {short.length > 0 && <section className="callgaps" aria-live="polite">
        <h3>{say(`Short ${day}`, `${day} कमी`, `${day} कमी`)}</h3>
        <ul>{short.map((g) => (
          <li key={g.site.id + g.trade}>
            <b>{g.site.name}: {people(g.short, g.trade)}</b>
            <span>{g.free.length
              ? say(`${g.free.map((w) => w.name).join(', ')} ${g.free.length === 1 ? 'is' : 'are'} free at the camp`, `${g.free.map((w) => w.name).join(', ')} कॅम्पमध्ये मोकळे`, `${g.free.map((w) => w.name).join(', ')} कैंप में खाली`)
              : say('Nobody free at the camp', 'कॅम्पमध्ये कोणी मोकळे नाही', 'कैंप में कोई खाली नहीं')}</span>
          </li>
        ))}</ul>
      </section>}

      <ul className="crewlist">
        {[...new Set(list.map((c) => c.site))].map((site) => {
          const crew = list.filter((c) => c.site === site), open = opened === site.id
          const yes = crew.filter((c) => answer(c) === 'coming').length, no = crew.filter((c) => answer(c) === 'cannot').length
          return (
            <li key={site.id}>
              <button className="crewhead" aria-expanded={open} onClick={() => setOpened(open ? null : site.id)}>
                <span className="main"><b>{site.name}</b>
                  <span>{crew[0].off ? say(`Stopped ${day}`, `${day} बंद`, `${day} बंद`) : `${crew.length} ${say(crew.length === 1 ? 'worker' : 'workers', 'कामगार', 'मज़दूर')}`}</span>
                  {no > 0 && <span className="bad">{no} {say("can't come", 'येऊ शकत नाहीत', 'नहीं आ सकते')}</span>}
                </span>
                {again && <span className="end">{yes}<small>/{crew.length}</small></span>}
                <Icon name="next" />
              </button>
              {open && <ul className="callrows">{crew.map((c) => {
                const a = answer(c), t = told(c)
                return (
                  <li key={c.worker.id}>
                    <Face worker={c.worker} trade={c.worker.trade} />
                    <span className="callee"><b>{c.worker.name}</b><small>{cap(tradeWord(c.worker.trade))}{c.worker.phone ? ` · ${c.worker.phone}` : ''}{isReal(c.worker.id) ? ` · ${say('real call', 'खरा फोन', 'असली कॉल')}` : ''}</small></span>
                    <span className={`said ${a ?? ''}`}>{!a && t ? say('Plan changed, call again', 'बदल झाला, पुन्हा फोन करा', 'बदलाव हुआ, फिर कॉल करें') : label(a, c.off)}</span>
                  </li>
                )
              })}</ul>}
            </li>
          )
        })}
      </ul>
      </div>
    </>
  )
}
