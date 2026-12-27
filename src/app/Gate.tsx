import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { WorkerArt } from '../components/Art'
import { auth, call, cloud, explain, Problem, server, type Invited } from '../services/cloud'
import { LANG_SHORT, setLang, useLang, type Lang } from '../services/i18n'
import { Icon } from '../components/Icon'
import { sampleFor } from '../domain/sample'
import { lastTeam, openBook, signOut } from '../services/store'
import { say } from '../services/words'
import '../styles/gate.css'

/*
 * Everything before the first screen: signing in, making an account, joining with a code, a forgotten password, and
 * setting up a company. Once someone is in a company this steps aside for the app.
 */
type At =
  | { at: 'loading' | 'app' | 'signin' | 'signup' | 'forgot' | 'newpass' }
  | { at: 'join'; signedIn: boolean }
  | { at: 'sent'; email: string; why: 'confirm' | 'reset' }
  | { at: 'setup'; name: string; left?: string | null }
  | { at: 'stuck'; why: string }

const link = new URLSearchParams(location.hash.slice(1)), RECOVERING = 'nirmaan-recovering'
const getSessionFlag = () => { try { return !!sessionStorage.getItem(RECOVERING) } catch { return false } }
const setSessionFlag = (on: boolean) => { try { if (on) sessionStorage.setItem(RECOVERING, '1'); else sessionStorage.removeItem(RECOVERING) } catch { /* private mode */ } }
if (link.get('type') === 'recovery') setSessionFlag(true)
const badLink = !!link.get('error_code')
const invited = new URLSearchParams(location.search).get('join') ?? ''
const forgetInvite = () => history.replaceState(null, '', location.pathname + location.hash)
const home = () => `${location.origin}/`
const LANGS: Lang[] = ['en', 'mr', 'hi']

export function Gate({ children }: { children: ReactNode }) {
  useLang()
  const [now, go] = useState<At>({ at: 'loading' })

  const enter = async () => {
    go({ at: 'loading' })
    try {
      const { session } = await auth(cloud.auth.getSession())
      if (!session) return go(invited ? { at: 'join', signedIn: false } : { at: 'signin' })
      if (getSessionFlag()) return go({ at: 'newpass' })
      if (await openBook(session.user.id)) { if (invited) forgetInvite(); return go({ at: 'app' }) }
      go(invited ? { at: 'join', signedIn: true } : { at: 'setup', name: String(session.user.user_metadata.name ?? ''), left: lastTeam(session.user.id) })
    } catch (e) {
      go({ at: 'stuck', why: explain(e) })
    }
  }
  useEffect(() => {
    const wait = setTimeout(() => void enter())
    return () => clearTimeout(wait)
  }, [])
  useEffect(() => {
    if (now.at !== 'app') return
    const { data } = cloud.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') location.reload() })
    return () => data.subscription.unsubscribe()
  }, [now.at])

  switch (now.at) {
    case 'app': return children
    case 'loading': return <main className="splash" aria-busy="true"><img src="/icon.svg" alt="" width="72" height="72" /><p role="status">{say('Opening Nirmaan', 'निर्माण सुरू होत आहे', 'निर्माण खुल रहा है')}</p><i className="track" /></main>
    case 'stuck': return (
      <Frame title={say("Can't open the book", 'डेटा उघडता आला नाही', 'डेटा खुल नहीं पाया')} sub={now.why}>
        <button className="btn go" onClick={() => void enter()}>{say('Try again', 'पुन्हा प्रयत्न करा', 'फिर कोशिश करें')}</button>
        <button className="textbtn" onClick={() => void signOut()}>{say('Sign out', 'साइन आउट', 'साइन आउट')}</button>
      </Frame>
    )
    case 'signin': return <SignIn go={go} enter={enter} />
    case 'signup': return <SignUp go={go} enter={enter} />
    case 'forgot': return <Forgot go={go} />
    case 'newpass': return <NewPassword enter={enter} />
    case 'sent': return <Sent {...now} go={go} />
    case 'join': return <Join signedIn={now.signedIn} go={go} enter={enter} />
    case 'setup': return <Setup name={now.name} left={now.left} go={go} enter={enter} />
  }
}
interface Way { go: (to: At) => void; enter: () => Promise<void> }

function Frame({ title, sub, children, back }: { title: string; sub?: ReactNode; children: ReactNode; back?: () => void }) {
  const lang = useLang()
  return (
    <div className="gate">
      <header className="crewband">
        <div className="gatetop">
          <p className="gatebrand"><img src="/icon.svg" alt="" width="44" height="44" /><span>Nirmaan<small lang="mr">निर्माण</small></span></p>
          <div className="langmini gate-lang" role="group" aria-label={say('Language', 'भाषा', 'भाषा')}>
            {LANGS.map((l) => <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>{LANG_SHORT[l]}</button>)}
          </div>
        </div>
        <p className="pitch">{say('The right people, material and money at every site.', 'प्रत्येक साईटवर योग्य कामगार, साहित्य आणि पैसे.', 'हर साइट पर सही लोग, सामान और पैसा।')}</p>
        <div className="crewline" aria-hidden="true"><WorkerArt trade="carpenter" /><WorkerArt trade="helper" /><WorkerArt trade="mason" /><WorkerArt trade="electrician" /></div>
        <i className="track" />
      </header>
      <main className="gatepaper">
        <div className="gateform">
          {back && <button type="button" className="round gateback" aria-label={say('Back', 'मागे', 'पीछे')} onClick={back}><Icon name="back" /></button>}
          <h1>{title}</h1>
          {sub && <p className="gatesub">{sub}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}

function useForm(work: () => Promise<unknown>) {
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState<Problem | Error | null>(null)
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    setBusy(true); setWrong(null)
    try { await work() } catch (x) { setWrong(x as Error) } finally { setBusy(false) }
  }
  return { busy, wrong, submit, said: wrong && <p className="gatewrong" role="alert">{explain(wrong)}</p>, clear: () => setWrong(null) }
}

const Email = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <label className="field"><span>{say('Email', 'ईमेल', 'ईमेल')}</span><input type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required maxLength={200} value={value} onChange={(e) => set(e.target.value)} /></label>
)
export function Password({ value, set, fresh, label }: { value: string; set: (v: string) => void; fresh?: boolean; label?: string }) {
  useLang()
  const [shown, setShown] = useState(false)
  return (
    <div className="field secret">
      <label><span>{label ?? say('Password', 'पासवर्ड', 'पासवर्ड')}</span><input type={shown ? 'text' : 'password'} name="password" autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? 8 : undefined} maxLength={72} aria-describedby={fresh ? 'pass-help' : undefined} value={value} onChange={(e) => set(e.target.value)} /></label>
      <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? say('Hide', 'लपवा', 'छुपाएँ') : say('Show', 'दाखवा', 'दिखाएँ')}</button>
      {fresh && <small id="pass-help" className={value.length >= 8 ? 'ok' : 'soft'}>{say('At least 8 characters', 'किमान 8 अक्षरे', 'कम से कम 8 अक्षर')}</small>}
    </div>
  )
}
const Name = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <label className="field"><span>{say('Your name', 'तुमचे नाव', 'आपका नाम')}</span><input name="name" autoComplete="name" required minLength={2} maxLength={40} value={value} onChange={(e) => set(e.target.value)} /></label>
)

function SignIn({ go, enter }: Way) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const form = useForm(async () => { await auth(cloud.auth.signInWithPassword({ email: email.trim(), password })); await enter() })
  const unconfirmed = form.wrong instanceof Problem && form.wrong.code === 'email_not_confirmed'
  return (
    <Frame title={say('Sign in', 'साइन इन', 'साइन इन')} sub={badLink ? <span className="bad">{say('That link has expired or was already used. If you confirmed your email, just sign in.', 'ही लिंक कालबाह्य झाली आहे. ईमेल कन्फर्म झाला असल्यास साइन इन करा.', 'यह लिंक एक्सपायर हो चुकी है। ईमेल कन्फर्म हो गया हो तो साइन इन करें।')}</span> : undefined}>
      <form onSubmit={form.submit}>
        <Email value={email} set={setEmail} />
        <Password value={password} set={setPassword} />
        <button type="button" className="textbtn forgot" onClick={() => go({ at: 'forgot' })}>{say('Forgot password?', 'पासवर्ड विसरलात?', 'पासवर्ड भूल गए?')}</button>
        {form.said}
        {unconfirmed && <button type="button" className="textbtn" onClick={() => go({ at: 'sent', email: email.trim(), why: 'confirm' })}>{say("I didn't get the email", 'ईमेल आला नाही', 'ईमेल नहीं मिला')}</button>}
        <button className="btn go" disabled={form.busy}>{form.busy ? say('Signing in…', 'साइन इन होत आहे…', 'साइन इन हो रहा है…') : say('Sign in', 'साइन इन', 'साइन इन')}</button>
      </form>
      <h2 className="newhere">{say('New here?', 'नवीन आहात?', 'नए हैं?')}</h2>
      <ul className="ways">
        <li><button onClick={() => go({ at: 'signup' })}><span className="who"><WorkerArt trade="mason" /></span><span><b>{say("I'm a contractor", 'मी कॉन्ट्रॅक्टर आहे', 'मैं कॉन्ट्रैक्टर हूँ')}</b>{say('Set up your company in a minute', 'मिनिटभरात कंपनी सुरू करा', 'एक मिनट में कंपनी शुरू करें')}</span><Icon name="next" /></button></li>
        <li><button onClick={() => go({ at: 'join', signedIn: false })}><span className="who sup"><WorkerArt trade="electrician" /></span><span><b>{say("I'm a site supervisor", 'मी साईट सुपरवायझर आहे', 'मैं साइट सुपरवाइज़र हूँ')}</b>{say('Join with the link or code your contractor sent', 'कॉन्ट्रॅक्टरने दिलेल्या कोडने सामील व्हा', 'कॉन्ट्रैक्टर के लिंक या कोड से जुड़ें')}</span><Icon name="next" /></button></li>
      </ul>
    </Frame>
  )
}

function SignUp({ go, enter }: Way) {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const form = useForm(async () => {
    const { session, user } = await auth(cloud.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() }, emailRedirectTo: home() } }))
    if (session) return enter()
    if (user && !user.identities?.length) throw new Problem('user_already_exists')
    go({ at: 'sent', email: email.trim(), why: 'confirm' })
  })
  return (
    <Frame title={say('Create your account', 'खाते तयार करा', 'खाता बनाएँ')} sub={say('For contractors. Supervisors join with a code instead.', 'कॉन्ट्रॅक्टरसाठी. सुपरवायझर कोडने सामील होतात.', 'कॉन्ट्रैक्टर के लिए। सुपरवाइज़र कोड से जुड़ते हैं।')} back={() => go({ at: 'signin' })}>
      <form onSubmit={form.submit}>
        <Name value={name} set={setName} />
        <Email value={email} set={setEmail} />
        <Password value={password} set={setPassword} fresh />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? say('Creating…', 'तयार होत आहे…', 'बन रहा है…') : say('Create account', 'खाते तयार करा', 'खाता बनाएँ')}</button>
      </form>
    </Frame>
  )
}

function Sent({ email, why, go }: { email: string; why: 'confirm' | 'reset'; go: Way['go'] }) {
  const [again, setAgain] = useState(false)
  const form = useForm(async () => {
    if (why === 'confirm') await auth(cloud.auth.resend({ type: 'signup', email, options: { emailRedirectTo: home() } }))
    else await auth(cloud.auth.resetPasswordForEmail(email, { redirectTo: home() }))
    setAgain(true)
  })
  return (
    <Frame title={say('Check your email', 'ईमेल तपासा', 'ईमेल देखें')} back={() => go({ at: 'signin' })}
      sub={why === 'confirm'
        ? <>{say('Open the link we sent to', 'आम्ही पाठवलेली लिंक उघडा:', 'यह लिंक खोलें:')} <b>{email}</b></>
        : <>{say('If this email has an account, a reset link is on its way:', 'खाते असल्यास रीसेट लिंक पाठवली आहे:', 'खाता होने पर रीसेट लिंक भेजी गई है:')} <b>{email}</b></>}>
      <button className="btn go" onClick={() => go({ at: 'signin' })}>{say('Go to sign in', 'साइन इनवर जा', 'साइन इन पर जाएँ')}</button>
      {form.said}
      <p className="gatenote" role="status">{again ? say('Sent again. Look in spam too.', 'पुन्हा पाठवले. स्पॅम फोल्डरही पहा.', 'फिर भेजा। स्पैम भी देखें।') : <>{say('Nothing after a few minutes? Look in spam, or', 'काही मिनिटांनीही आले नाही? स्पॅम पहा किंवा', 'कुछ मिनट में नहीं आया? स्पैम देखें या')} <button className="textbtn" disabled={form.busy} onClick={() => void form.submit()}>{say('send it again', 'पुन्हा पाठवा', 'फिर भेजें')}</button></>}</p>
    </Frame>
  )
}

function Forgot({ go }: { go: Way['go'] }) {
  const [email, setEmail] = useState('')
  const form = useForm(async () => {
    await auth(cloud.auth.resetPasswordForEmail(email.trim(), { redirectTo: home() }))
    go({ at: 'sent', email: email.trim(), why: 'reset' })
  })
  return (
    <Frame title={say('Forgot your password?', 'पासवर्ड विसरलात?', 'पासवर्ड भूल गए?')} sub={say("We'll email you a link to set a new one.", 'नवीन पासवर्डसाठी ईमेलवर लिंक पाठवू.', 'नए पासवर्ड के लिए ईमेल पर लिंक भेजेंगे।')} back={() => go({ at: 'signin' })}>
      <form onSubmit={form.submit}>
        <Email value={email} set={setEmail} />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? say('Sending…', 'पाठवत आहे…', 'भेज रहे हैं…') : say('Send the link', 'लिंक पाठवा', 'लिंक भेजें')}</button>
      </form>
    </Frame>
  )
}

function NewPassword({ enter }: { enter: Way['enter'] }) {
  const [password, setPassword] = useState('')
  const form = useForm(async () => {
    await auth(cloud.auth.updateUser({ password }))
    setSessionFlag(false)
    await enter()
  })
  return (
    <Frame title={say('Set a new password', 'नवीन पासवर्ड ठेवा', 'नया पासवर्ड रखें')}>
      <form onSubmit={form.submit}>
        <Password value={password} set={setPassword} fresh label={say('New password', 'नवीन पासवर्ड', 'नया पासवर्ड')} />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? say('Saving…', 'जतन होत आहे…', 'सेव हो रहा है…') : say('Save and continue', 'जतन करा आणि पुढे जा', 'सेव करें और आगे बढ़ें')}</button>
      </form>
    </Frame>
  )
}

const spaced = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10).replace(/^(.{5})(.+)/, '$1-$2')

function Join({ signedIn, go, enter }: Way & { signedIn: boolean }) {
  const [code, setCode] = useState(spaced(invited)), [from, setFrom] = useState<Invited | null>(null)
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const [have, setHave] = useState(false)
  const look = useForm(async () => {
    const found = await server<Invited>('join', { code })
    setFrom(found); setName(found.name)
  })
  const join = useForm(async () => {
    const mail = email.trim()
    if (!signedIn && !have) await server('join', { code, name: name.trim(), email: mail, password })
    if (!signedIn) await auth(cloud.auth.signInWithPassword({ email: mail, password }))
    if (signedIn || have) await call('accept_invite', { p_code: code })
    forgetInvite()
    await enter()
  })
  useEffect(() => { if (spaced(invited).length === 11) void look.submit() }, [])

  if (!from) {
    return (
      <Frame title={say('Join your team', 'टीममध्ये सामील व्हा', 'टीम से जुड़ें')} sub={say('Enter the code your contractor sent you.', 'कॉन्ट्रॅक्टरने पाठवलेला कोड भरा.', 'कॉन्ट्रैक्टर का भेजा कोड भरें।')} back={() => (signedIn ? go({ at: 'setup', name: '' }) : go({ at: 'signin' }))}>
        <form onSubmit={look.submit}>
          <label className="field code"><span>{say('Code', 'कोड', 'कोड')}</span><input name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required placeholder="ABCDE-23456" value={code} onChange={(e) => { setCode(spaced(e.target.value)); look.clear() }} /></label>
          {look.said}
          <button className="btn go" disabled={look.busy || code.length < 11}>{look.busy ? say('Checking…', 'तपासत आहे…', 'जाँच हो रही है…') : say('Continue', 'पुढे जा', 'आगे बढ़ें')}</button>
        </form>
      </Frame>
    )
  }
  const taken = join.wrong instanceof Problem && join.wrong.code === 'email_exists'
  return (
    <Frame title={have ? say('Sign in to join', 'सामील होण्यासाठी साइन इन करा', 'जुड़ने के लिए साइन इन करें') : say('Join your team', 'टीममध्ये सामील व्हा', 'टीम से जुड़ें')} back={() => { setFrom(null); setHave(false); join.clear() }}>
      <div className="ticket">
        <span className="who sup"><WorkerArt trade="electrician" /></span>
        <p><small>{from.role === 'supervisor' ? say('Site supervisor', 'साईट सुपरवायझर', 'साइट सुपरवाइज़र') : say('Office manager', 'ऑफिस मॅनेजर', 'ऑफ़िस मैनेजर')}</small><b>{from.company}</b>
          {from.sites.length > 0 && <span className="plates">{from.sites.map((s) => <span key={s} className="plate">{s}</span>)}</span>}</p>
      </div>
      <form onSubmit={join.submit}>
        {!signedIn && <>
          {!have && <Name value={name} set={setName} />}
          <Email value={email} set={setEmail} />
          <Password value={password} set={setPassword} fresh={!have} />
        </>}
        {join.said}
        {taken && !have && <button type="button" className="textbtn" onClick={() => { setHave(true); join.clear() }}>{say('Sign in with that account', 'त्या खात्याने साइन इन करा', 'उस खाते से साइन इन करें')}</button>}
        <button className="btn go" disabled={join.busy}>{join.busy ? say('Joining…', 'सामील होत आहे…', 'जुड़ रहे हैं…') : `${say('Join', 'सामील व्हा', 'जुड़ें')} ${from.company}`}</button>
      </form>
      {!signedIn && !taken && <button className="textbtn lone" onClick={() => { setHave(!have); join.clear() }}>{have ? say("I don't have an account yet", 'माझे अजून खाते नाही', 'मेरा अभी खाता नहीं है') : say('I already have an account', 'माझे आधीच खाते आहे', 'मेरा पहले से खाता है')}</button>}
    </Frame>
  )
}

function Setup({ name: known, left, go, enter }: Way & { name: string; left?: string | null }) {
  const [step, setStep] = useState(0)
  const [company, setCompany] = useState(''), [name, setName] = useState(known), [bank, setBank] = useState(0)
  const [start, setStart] = useState<'own' | 'sample'>('own')
  const form = useForm(async () => {
    if (step === 0) return setStep(1)
    const { today: _, ...records } = start === 'sample' ? sampleFor(await call<string>('today')) : { today: '', sites: [], workers: [], cash: { bank, coming: [] } }
    await call('create_company', { p_company: company.trim(), p_name: name.trim(), p_records: records })
    await enter()
  })
  return (
    <Frame title={step ? say('What should we start with?', 'कशाने सुरुवात करायची?', 'किससे शुरुआत करें?') : say('Set up your company', 'कंपनी सुरू करा', 'कंपनी सेटअप करें')} sub={!step && left ? <span className="bad">{say(`You're no longer on the ${left} team. If that's a mistake, ask them for a new link. You can also start your own company here.`, `तुम्ही आता ${left} टीममध्ये नाही. नवीन लिंक मागा किंवा स्वतःची कंपनी सुरू करा.`, `अब आप ${left} टीम में नहीं हैं। नई लिंक मांगें या अपनी कंपनी शुरू करें।`)}</span> : undefined} back={step ? () => setStep(0) : undefined}>
      <ol className="stops" aria-label={say(`Step ${step + 1} of 2`, `टप्पा ${step + 1} / 2`, `चरण ${step + 1} / 2`)}><li className="done">{say('Company', 'कंपनी', 'कंपनी')}</li><li className={step ? 'done' : ''}>{say('Records', 'नोंदी', 'रिकॉर्ड')}</li></ol>
      <form onSubmit={form.submit}>
        {step === 0 ? <>
          <label className="field"><span>{say('Company name', 'कंपनीचे नाव', 'कंपनी का नाम')}</span><input name="organization" autoComplete="organization" required minLength={2} maxLength={60} placeholder={say('Patil Constructions', 'पाटील कन्स्ट्रक्शन्स', 'पाटिल कंस्ट्रक्शन')} value={company} onChange={(e) => setCompany(e.target.value)} /></label>
          <Name value={name} set={setName} />
        </> : <>
          <div className="choices2" role="radiogroup" aria-label={say('Start with', 'सुरुवात', 'शुरुआत')}>
            <button type="button" role="radio" aria-checked={start === 'own'} onClick={() => setStart('own')}><b>{say('My own sites', 'माझ्या स्वतःच्या साईट', 'मेरी अपनी साइट')}</b><span>{say('Start empty, then add your sites and workers.', 'रिकामे सुरू करा आणि तुमच्या साईट व कामगार जोडा.', 'खाली शुरू करें, फिर अपनी साइट और मज़दूर जोड़ें।')}</span></button>
            <button type="button" role="radio" aria-checked={start === 'sample'} onClick={() => setStart('sample')}><b>{say('A made-up example', 'नमुना डेटा', 'नमूना डेटा')}</b><span>{say('5 sites and 104 workers to try things on. You can load your own records later.', '5 साईट आणि 104 कामगार सराव करण्यासाठी. नंतर तुमचा डेटा टाकता येईल.', 'अभ्यास के लिए 5 साइट और 104 मज़दूर। बाद में अपना डेटा डालें।')}</span></button>
          </div>
          {start === 'own' && <label className="field"><span>{say('Money in the bank today, in rupees', 'आज बँकेत असलेली रक्कम (रुपये)', 'आज बैंक में रकम (रुपये)')}</span><input name="bank" inputMode="numeric" autoComplete="off" placeholder="0" value={bank ? bank.toLocaleString('en-IN') : ''} onChange={(e) => setBank(Number(e.target.value.replace(/\D/g, '').slice(0, 11)))} /></label>}
        </>}
        {form.said}
        <button className="btn go" disabled={form.busy}>{step === 0 ? say('Continue', 'पुढे जा', 'आगे बढ़ें') : form.busy ? say('Setting up…', 'तयार होत आहे…', 'सेटअप हो रहा है…') : say('Open Nirmaan', 'निर्माण उघडा', 'निर्माण खोलें')}</button>
      </form>
      {step === 0 && <p className="gatenote">{say("Joining someone else's company?", 'दुसऱ्याच्या कंपनीत सामील व्हायचे?', 'किसी और की कंपनी से जुड़ रहे हैं?')} <button className="textbtn" onClick={() => go({ at: 'join', signedIn: true })}>{say('Enter a code', 'कोड भरा', 'कोड भरें')}</button></p>}
      <button className="textbtn lone" onClick={() => void signOut()}>{say('Sign out', 'साइन आउट', 'साइन आउट')}</button>
    </Frame>
  )
}
