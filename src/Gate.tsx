import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { WorkerArt } from './Art'
import { auth, call, cloud, explain, Problem, server, type Invited } from './cloud'
import { Icon } from './Icon'
import { sampleFor } from './sample'
import { lastTeam, openBook, signOut } from './store'
import './gate.css'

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

// What the link in an email left in the address, read before the sign-in library tidies it away.
const link = new URLSearchParams(location.hash.slice(1)), RECOVERING = 'nirmaan-recovering'
if (link.get('type') === 'recovery') sessionStorage.setItem(RECOVERING, '1')
const badLink = !!link.get('error_code')
const invited = new URLSearchParams(location.search).get('join') ?? ''
const forgetInvite = () => history.replaceState(null, '', location.pathname + location.hash)

const home = () => `${location.origin}/`

export function Gate({ children }: { children: ReactNode }) {
  const [now, go] = useState<At>({ at: 'loading' })

  const enter = async () => {
    go({ at: 'loading' })
    try {
      const { session } = await auth(cloud.auth.getSession())
      if (!session) return go(invited ? { at: 'join', signedIn: false } : { at: 'signin' })
      if (sessionStorage.getItem(RECOVERING)) return go({ at: 'newpass' })
      if (await openBook(session.user.id)) { if (invited) forgetInvite(); return go({ at: 'app' }) }
      go(invited ? { at: 'join', signedIn: true } : { at: 'setup', name: String(session.user.user_metadata.name ?? ''), left: lastTeam(session.user.id) })
    } catch (e) {
      go({ at: 'stuck', why: explain(e) })
    }
  }
  useEffect(() => {
    // Wait a tick, so a page mounted twice in development opens the book once.
    const wait = setTimeout(() => void enter())
    return () => clearTimeout(wait)
  }, [])
  // Signed out in another tab, or by the server: nothing here should stay on screen.
  useEffect(() => {
    if (now.at !== 'app') return
    const { data } = cloud.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') location.reload() })
    return () => data.subscription.unsubscribe()
  }, [now.at])

  switch (now.at) {
    case 'app': return children
    case 'loading': return <main className="splash" aria-busy="true"><img src="/icon.svg" alt="" width="72" height="72" /><p role="status">Opening Nirmaan</p><i className="track" /></main>
    case 'stuck': return (
      <Frame title="Can't open the book" sub={now.why}>
        <button className="btn go" onClick={() => void enter()}>Try again</button>
        <button className="textbtn" onClick={() => void signOut()}>Sign out</button>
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

/** The one layout: the crew on their platform, then a sheet of paper with one job on it. */
function Frame({ title, sub, children, back }: { title: string; sub?: ReactNode; children: ReactNode; back?: () => void }) {
  return (
    <div className="gate">
      <header className="crewband">
        <p className="gatebrand"><img src="/icon.svg" alt="" width="44" height="44" /><span>Nirmaan<small lang="mr">निर्माण</small></span></p>
        <p className="pitch">The right people, material and money at every site.</p>
        <div className="crewline" aria-hidden="true"><WorkerArt trade="carpenter" /><WorkerArt trade="helper" /><WorkerArt trade="mason" /><WorkerArt trade="electrician" /></div>
        <i className="track" />
      </header>
      <main className="gatepaper">
        <div className="gateform">
          {back && <button type="button" className="round gateback" aria-label="Back" onClick={back}><Icon name="back" /></button>}
          <h1>{title}</h1>
          {sub && <p className="gatesub">{sub}</p>}
          {children}
        </div>
      </main>
    </div>
  )
}

/** Runs a form once at a time and keeps what went wrong. */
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
  <label className="field"><span>Email</span><input type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required maxLength={200} value={value} onChange={(e) => set(e.target.value)} /></label>
)
export function Password({ value, set, fresh, label = 'Password' }: { value: string; set: (v: string) => void; fresh?: boolean; label?: string }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="field secret">
      <label><span>{label}</span><input type={shown ? 'text' : 'password'} name="password" autoComplete={fresh ? 'new-password' : 'current-password'} required minLength={fresh ? 8 : undefined} maxLength={72} aria-describedby={fresh ? 'pass-help' : undefined} value={value} onChange={(e) => set(e.target.value)} /></label>
      <button type="button" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
      {fresh && <small id="pass-help" className={value.length >= 8 ? 'ok' : 'soft'}>At least 8 characters</small>}
    </div>
  )
}
const Name = ({ value, set }: { value: string; set: (v: string) => void }) => (
  <label className="field"><span>Your name</span><input name="name" autoComplete="name" required minLength={2} maxLength={40} value={value} onChange={(e) => set(e.target.value)} /></label>
)

function SignIn({ go, enter }: Way) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const form = useForm(async () => { await auth(cloud.auth.signInWithPassword({ email: email.trim(), password })); await enter() })
  const unconfirmed = form.wrong instanceof Problem && form.wrong.code === 'email_not_confirmed'
  return (
    <Frame title="Sign in" sub={badLink ? <span className="bad">That link has expired or was already used. If you confirmed your email, just sign in.</span> : undefined}>
      <form onSubmit={form.submit}>
        <Email value={email} set={setEmail} />
        <Password value={password} set={setPassword} />
        <button type="button" className="textbtn forgot" onClick={() => go({ at: 'forgot' })}>Forgot password?</button>
        {form.said}
        {unconfirmed && <button type="button" className="textbtn" onClick={() => go({ at: 'sent', email: email.trim(), why: 'confirm' })}>I didn't get the email</button>}
        <button className="btn go" disabled={form.busy}>{form.busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <h2 className="newhere">New here?</h2>
      <ul className="ways">
        <li><button onClick={() => go({ at: 'signup' })}><span className="who"><WorkerArt trade="mason" /></span><span><b>I'm a contractor</b>Set up your company in a minute</span><Icon name="next" /></button></li>
        <li><button onClick={() => go({ at: 'join', signedIn: false })}><span className="who sup"><WorkerArt trade="electrician" /></span><span><b>I'm a site supervisor</b>Join with the link or code your contractor sent</span><Icon name="next" /></button></li>
      </ul>
    </Frame>
  )
}

function SignUp({ go, enter }: Way) {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('')
  const form = useForm(async () => {
    const { session, user } = await auth(cloud.auth.signUp({ email: email.trim(), password, options: { data: { name: name.trim() }, emailRedirectTo: home() } }))
    if (session) return enter()
    // The server answers this way for an email that already has an account, so nobody can fish for who is registered.
    if (user && !user.identities?.length) throw new Problem('user_already_exists')
    go({ at: 'sent', email: email.trim(), why: 'confirm' })
  })
  return (
    <Frame title="Create your account" sub="For contractors. Supervisors join with a code instead." back={() => go({ at: 'signin' })}>
      <form onSubmit={form.submit}>
        <Name value={name} set={setName} />
        <Email value={email} set={setEmail} />
        <Password value={password} set={setPassword} fresh />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? 'Creating…' : 'Create account'}</button>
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
    <Frame title="Check your email" back={() => go({ at: 'signin' })}
      sub={why === 'confirm' ? <>Open the link we sent to <b>{email}</b>, then sign in.</> : <>If <b>{email}</b> has an account, a link to set a new password is on its way.</>}>
      <button className="btn go" onClick={() => go({ at: 'signin' })}>Go to sign in</button>
      {form.said}
      <p className="gatenote" role="status">{again ? 'Sent again. Look in spam too.' : <>Nothing after a few minutes? Look in spam, or <button className="textbtn" disabled={form.busy} onClick={() => void form.submit()}>send it again</button></>}</p>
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
    <Frame title="Forgot your password?" sub="We'll email you a link to set a new one." back={() => go({ at: 'signin' })}>
      <form onSubmit={form.submit}>
        <Email value={email} set={setEmail} />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? 'Sending…' : 'Send the link'}</button>
      </form>
    </Frame>
  )
}

function NewPassword({ enter }: { enter: Way['enter'] }) {
  const [password, setPassword] = useState('')
  const form = useForm(async () => {
    await auth(cloud.auth.updateUser({ password }))
    sessionStorage.removeItem(RECOVERING)
    await enter()
  })
  return (
    <Frame title="Set a new password">
      <form onSubmit={form.submit}>
        <Password value={password} set={setPassword} fresh label="New password" />
        {form.said}
        <button className="btn go" disabled={form.busy}>{form.busy ? 'Saving…' : 'Save and continue'}</button>
      </form>
    </Frame>
  )
}

const spaced = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10).replace(/^(.{5})(.+)/, '$1-$2')

/** First the code, then who it is from, then the account. */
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
      <Frame title="Join your team" sub="Enter the code your contractor sent you." back={() => (signedIn ? go({ at: 'setup', name: '' }) : go({ at: 'signin' }))}>
        <form onSubmit={look.submit}>
          <label className="field code"><span>Code</span><input name="code" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} required placeholder="ABCDE-23456" value={code} onChange={(e) => { setCode(spaced(e.target.value)); look.clear() }} /></label>
          {look.said}
          <button className="btn go" disabled={look.busy || code.length < 11}>{look.busy ? 'Checking…' : 'Continue'}</button>
        </form>
      </Frame>
    )
  }
  const taken = join.wrong instanceof Problem && join.wrong.code === 'email_exists'
  return (
    <Frame title={have ? 'Sign in to join' : 'Join your team'} back={() => { setFrom(null); setHave(false); join.clear() }}>
      <div className="ticket">
        <span className="who sup"><WorkerArt trade="electrician" /></span>
        <p><small>{from.role === 'supervisor' ? 'Site supervisor' : 'Office manager'}</small><b>{from.company}</b>
          {from.sites.length > 0 && <span className="plates">{from.sites.map((s) => <span key={s} className="plate">{s}</span>)}</span>}</p>
      </div>
      <form onSubmit={join.submit}>
        {!signedIn && <>
          {!have && <Name value={name} set={setName} />}
          <Email value={email} set={setEmail} />
          <Password value={password} set={setPassword} fresh={!have} />
        </>}
        {join.said}
        {taken && !have && <button type="button" className="textbtn" onClick={() => { setHave(true); join.clear() }}>Sign in with that account</button>}
        <button className="btn go" disabled={join.busy}>{join.busy ? 'Joining…' : `Join ${from.company}`}</button>
      </form>
      {!signedIn && !taken && <button className="textbtn lone" onClick={() => { setHave(!have); join.clear() }}>{have ? "I don't have an account yet" : 'I already have an account'}</button>}
    </Frame>
  )
}

/** Two stops: the company, then what to start with. */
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
    <Frame title={step ? 'What should we start with?' : 'Set up your company'} sub={!step && left ? <span className="bad">You're no longer on the {left} team. If that's a mistake, ask them for a new link. You can also start your own company here.</span> : undefined} back={step ? () => setStep(0) : undefined}>
      <ol className="stops" aria-label={`Step ${step + 1} of 2`}><li className="done">Company</li><li className={step ? 'done' : ''}>Records</li></ol>
      <form onSubmit={form.submit}>
        {step === 0 ? <>
          <label className="field"><span>Company name</span><input name="organization" autoComplete="organization" required minLength={2} maxLength={60} placeholder="Patil Constructions" value={company} onChange={(e) => setCompany(e.target.value)} /></label>
          <Name value={name} set={setName} />
        </> : <>
          <div className="choices2" role="radiogroup" aria-label="Start with">
            <button type="button" role="radio" aria-checked={start === 'own'} onClick={() => setStart('own')}><b>My own sites</b><span>Start empty, then add your sites and workers.</span></button>
            <button type="button" role="radio" aria-checked={start === 'sample'} onClick={() => setStart('sample')}><b>A made-up example</b><span>5 sites and 104 workers to try things on. You can load your own records later.</span></button>
          </div>
          {start === 'own' && <label className="field"><span>Money in the bank today, in rupees</span><input name="bank" inputMode="numeric" autoComplete="off" placeholder="0" value={bank ? bank.toLocaleString('en-IN') : ''} onChange={(e) => setBank(Number(e.target.value.replace(/\D/g, '').slice(0, 11)))} /></label>}
        </>}
        {form.said}
        <button className="btn go" disabled={form.busy}>{step === 0 ? 'Continue' : form.busy ? 'Setting up…' : 'Open Nirmaan'}</button>
      </form>
      {step === 0 && <p className="gatenote">Joining someone else's company? <button className="textbtn" onClick={() => go({ at: 'join', signedIn: true })}>Enter a code</button></p>}
      <button className="textbtn lone" onClick={() => void signOut()}>Sign out</button>
    </Frame>
  )
}
