import { say } from '../services/words'
import { alertsOn, askAlerts, canAlert } from '../services/offline'
import { chooseView, currentView } from '../app/view'
import { useEffect, useState } from 'react'
import { auth, call, cloud, explain, problem, type Role } from '../services/cloud'
import type { SiteId } from '../domain/data'
import { shortDate } from '../domain/dates'
import { LANG_LABELS, setLang, useLang, useT, type Lang } from '../services/i18n'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Password } from '../app/Gate'
import { initials } from '../app/Phone'
import { Pick, useApp } from '../app/shared'
import { signOut } from '../services/store'

export const ROLE_NAME: Record<Role, string> = { owner: 'Contractor', manager: 'Office manager', supervisor: 'Site supervisor' }
const ROLE_SAYS: Record<'manager' | 'supervisor', string> = {
  manager: 'Sees every site and all the money. Can change anything except the team.',
  supervisor: 'Sees only their own sites. Marks attendance and reports material, progress and problems. Never sees budgets, bills or the bank.',
}
interface Person { user_id: string; name: string; role: Role; sites: SiteId[] }
interface Invite { id: string; code: string; name: string; role: Role; sites: SiteId[]; expires_at: string }

const pretty = (code: string) => `${code.slice(0, 5)}-${code.slice(5)}`

/** Who can open the app, and the codes waiting to be used. */
export function TeamSheet() {
  const { state, me } = useApp()
  const [people, setPeople] = useState<Person[] | null>(null), [invites, setInvites] = useState<Invite[]>([])
  const [wrong, setWrong] = useState<string | null>(null), [adding, setAdding] = useState(false), [picked, setPicked] = useState<string | null>(null)

  const load = async () => {
    const [a, b] = await Promise.all([
      cloud.from('members').select('user_id, name, role, sites').order('joined_at'),
      cloud.from('invites').select('id, code, name, role, sites, expires_at').gt('expires_at', new Date().toISOString()).order('created_at', { ascending: false }),
    ])
    if (a.error || b.error) return setWrong(explain(problem((a.error ?? b.error)!)))
    setPeople(a.data as Person[]); setInvites(b.data as Invite[]); setWrong(null)
  }
  useEffect(() => { void load() }, [])
  const does = async (work: Promise<unknown>) => { try { await work; setPicked(null); await load() } catch (e) { setWrong(explain(e)) } }
  const where = (p: { role: Role; sites: SiteId[] }) => p.role === 'supervisor' ? `${ROLE_NAME.supervisor}, ${ops.listOf(p.sites.map((s) => ops.site(state, s)?.name ?? 'a site no longer here'))}` : ROLE_NAME[p.role]

  if (adding) return <Add done={() => { setAdding(false); void load() }} />
  return (
    <>
      <h2>Supervisors and managers</h2>
      <p className="soft">You can run everything yourself. Add a supervisor if you want them to mark attendance and report shortages from the site, so you don't have to call. Workers never need the app.</p>
      <button className="btn go addperson" onClick={() => setAdding(true)}>Add a supervisor or manager</button>
      {wrong && <p className="note bad" role="alert">{wrong}</p>}
      {!people && !wrong && <p className="empty" role="status">Loading…</p>}
      {invites.length > 0 && (
        <section className="part">
          <h3>Waiting to join</h3>
          <ul className="codes">{invites.map((i) => (
            <li key={i.id}>
              <Ticket invite={i} says={where(i)} />
              <button className="textbtn danger" onClick={() => void does(call('cancel_invite', { p_id: i.id }))}>Cancel this link</button>
            </li>
          ))}</ul>
        </section>
      )}
      {people && (
        <section className="part">
          <h3>Joined</h3>
          <ul className="list people">
            {people.map((p) => {
              const fixed = p.role === 'owner'
              const row = <><i className={`avatar ${p.role}`}>{initials(p.name)}</i><span className="main"><b>{p.name}{p.user_id === me.id && ' (you)'}</b><span>{where(p)}</span></span>{!fixed && <Icon name="next" />}</>
              return (
                <li key={p.user_id}>
                  {fixed ? <div className="row">{row}</div> : <button aria-expanded={picked === p.user_id} onClick={() => setPicked(picked === p.user_id ? null : p.user_id)}>{row}</button>}
                  {picked === p.user_id && <Change person={p} does={does} />}
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}

function Access({ role, setRole, sites, setSites }: { role: 'manager' | 'supervisor'; setRole: (r: 'manager' | 'supervisor') => void; sites: SiteId[]; setSites: (s: SiteId[]) => void }) {
  const { state } = useApp()
  const all = ops.sites(state)
  return (
    <>
      <Pick label="What do they do?" value={role} set={setRole} options={[['supervisor', ROLE_NAME.supervisor], ['manager', ROLE_NAME.manager]]} />
      <p className="soft rolesays">{ROLE_SAYS[role]}</p>
      {role === 'supervisor' && (all.length ? (
        <fieldset className="pick sites"><legend>Which sites do they look after?</legend>
          {all.map((s) => <button key={s.id} type="button" aria-pressed={sites.includes(s.id)} onClick={() => setSites(sites.includes(s.id) ? sites.filter((x) => x !== s.id) : [...sites, s.id])}>{s.name}</button>)}
        </fieldset>
      ) : <p className="note bad">Add a site first, so there is one to look after.</p>)}
    </>
  )
}

function Add({ done }: { done: () => void }) {
  const [name, setName] = useState(''), [role, setRole] = useState<'manager' | 'supervisor'>('supervisor'), [sites, setSites] = useState<SiteId[]>([])
  const [made, setMade] = useState<string | null>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState<string | null>(null)
  const missing = name.trim().length < 2 ? 'Enter a name first' : role === 'supervisor' && !sites.length ? 'Pick at least one site' : null
  const make = async () => {
    setBusy(true); setWrong(null)
    try { setMade(await call<string>('create_invite', { p_name: name.trim(), p_role: role, p_sites: sites })) } catch (e) { setWrong(explain(e)) }
    setBusy(false)
  }
  if (made) {
    return (
      <>
        <h2>Send this to {name.trim().split(' ')[0]}</h2>
        <p className="soft">Send it on WhatsApp. They tap it, choose a password, and see only what you allowed. It works once, for a week, so send it only to them.</p>
        <Ticket invite={{ code: made, name: name.trim() }} says={ROLE_NAME[role]} />
        <button className="textbtn lone" onClick={done}>Back to the list</button>
      </>
    )
  }
  return (
    <>
      <h2>Add a supervisor or manager</h2>
      <label className="field"><span>Name</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <Access role={role} setRole={setRole} sites={sites} setSites={setSites} />
      {wrong && <p className="note bad" role="alert">{wrong}</p>}
      <div className="confirm"><button className="btn go" disabled={!!missing || busy} onClick={() => void make()}>{missing ?? (busy ? 'Making the link…' : 'Get their link')}</button></div>
      <button className="textbtn lone" onClick={done}>Back to the list</button>
    </>
  )
}

/** A code to hand over, shaped like a ticket. */
function Ticket({ invite, says }: { invite: Handed; says: string }) {
  const { company } = useApp()
  const [copied, setCopied] = useState(false)
  const url = `${location.origin}/?join=${invite.code}`
  const text = `Join ${company.name} on Nirmaan. Open ${url} or enter the code ${pretty(invite.code)}.`
  const send = async () => {
    if (navigator.share) { try { await navigator.share({ text }) } catch { /* they closed the share sheet */ } return }
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 3000) } catch { /* the code is on screen to read out */ }
  }
  return (
    <div className="ticket code">
      <p><small>{invite.name}, {says[0].toLowerCase() + says.slice(1)}</small><b>{pretty(invite.code)}</b>{invite.expires_at && <small>Works until {shortDate(invite.expires_at.slice(0, 10))}</small>}</p>
      <button className="btn small" onClick={() => void send()}>{copied ? 'Copied' : 'share' in navigator ? 'Send' : 'Copy link'}</button>
    </div>
  )
}
type Handed = { code: string; name: string; expires_at?: string }

function Change({ person, does }: { person: Person; does: (w: Promise<unknown>) => Promise<void> }) {
  const [role, setRole] = useState<'manager' | 'supervisor'>(person.role === 'manager' ? 'manager' : 'supervisor'), [sites, setSites] = useState(person.sites)
  const [sure, setSure] = useState(false)
  const same = role === person.role && [...sites].sort().join() === [...person.sites].sort().join()
  return (
    <div className="pinbox">
      <Access role={role} setRole={setRole} sites={sites} setSites={setSites} />
      <button className="btn" disabled={same || (role === 'supervisor' && !sites.length)} onClick={() => void does(call('set_member', { p_user: person.user_id, p_role: role, p_sites: sites }))}>{same ? 'No change yet' : 'Save'}</button>
      <button className="textbtn danger" onClick={() => (sure ? void does(call('remove_member', { p_user: person.user_id })) : setSure(true))}>{sure ? `Tap again to take ${person.name.split(' ')[0]} off the team` : 'Take off the team'}</button>
    </div>
  )
}

/** The person signed in: their name, password and the way out. */
export function AccountSheet() {
  const { state, me, company, role, waiting, open } = useApp()
  const [name, setName] = useState(me.name), [changing, setChanging] = useState(false), [password, setPassword] = useState('')
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null), [sure, setSure] = useState(false)
  const does = async (work: () => Promise<unknown>, text: string) => { try { await work(); setSaid({ text, bad: false }) } catch (e) { setSaid({ text: explain(e), bad: true }) } }
  const office = currentView() === 'office', t = useT(), lang = useLang()
  return (
    <>
      <div className="account">
        <i className={`avatar big ${role}`}>{initials(me.name)}</i>
        <h2>{me.name}</h2>
        <p>{ROLE_NAME[role]}, {company.name}</p>
        {role === 'supervisor' && <p className="plates">{me.sites.map((s) => ops.site(state, s)).filter(Boolean).map((s) => <span key={s.id} className="plate">{s.name}</span>)}</p>}
      </div>
      <ul className="list menu">
        {role === 'owner' && <li><button onClick={() => open({ kind: 'team' })}><span className="main"><b>Supervisors and managers</b><span>Optional. Let someone at a site report for you</span></span><Icon name="next" /></button></li>}
        {role !== 'supervisor' && <li><button onClick={() => chooseView(office ? 'phone' : 'office')}><span className="main"><b>{office ? 'Phone view' : 'Wide view'}</b><span>{office ? 'The same records, made for a phone' : 'Every site side by side, for a computer'}</span></span><Icon name="next" /></button></li>}
      </ul>
      <Pick label={t('Language')} value={lang} set={setLang} options={(['en', 'mr', 'hi'] as Lang[]).map((l) => [l, LANG_LABELS[l]])} />
      <label className="field"><span>Your name, shown beside your changes</span><input value={name} maxLength={40} autoComplete="name" onChange={(e) => setName(e.target.value)} /></label>
      {name.trim() !== me.name && <button className="btn wide" disabled={name.trim().length < 2} onClick={() => void does(async () => { await call('rename_me', { p_name: name.trim() }); location.reload() }, 'Saved')}>Save name</button>}
      {changing ? (
        <form onSubmit={(e) => { e.preventDefault(); void does(async () => { await auth(cloud.auth.updateUser({ password })); setChanging(false); setPassword('') }, 'Password changed.') }}>
          <Password value={password} set={setPassword} fresh label="New password" />
          <button className="btn wide">Save password</button>
        </form>
      ) : <button className="textbtn lone" onClick={() => setChanging(true)}>Change password</button>}
      {said && <p role="status" className={said.bad ? 'note bad' : 'note ok'}>{said.text}</p>}
      {canAlert() && (alertsOn()
        ? <p className="soft">{say('Alerts are on while the app is open.', 'अ‍ॅप उघडे असताना सूचना चालू आहेत.', 'ऐप खुला रहने पर सूचनाएँ चालू हैं।')}</p>
        : <button className="textbtn lone" onClick={() => void askAlerts().then((ok) => setSaid(ok ? { text: 'Alerts are on while the app is open.', bad: false } : { text: 'The browser blocked alerts. Allow them in its site settings.', bad: true }))}>{say('Turn on alerts', 'सूचना चालू करा', 'सूचनाएँ चालू करें')}</button>)}
      <button className="btn quiet wide" onClick={() => (waiting && !sure ? setSure(true) : void signOut())}>{sure ? 'Sign out anyway' : 'Sign out'}</button>
      {sure && <p className="note bad">{waiting} {waiting === 1 ? "change hasn't" : "changes haven't"} been sent yet. They stay on this phone and go when you sign in here again today.</p>}
      <DeleteAccount />
      <p className="soft"><a href="/privacy.html" target="_blank" rel="noopener">{say('Privacy and terms', 'गोपनीयता आणि अटी', 'निजता और शर्तें')}</a></p>
    </>
  )
}

/** Removes the login, and for the contractor the whole company with it. */
function DeleteAccount() {
  const { role, company } = useApp()
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(''), [problem, setProblem] = useState('')
  const owner = role === 'owner'
  const go = async () => {
    try {
      // Photo files sit outside the database, so they are removed first.
      if (owner) {
        const { data } = await cloud.from('photos').select('path').limit(1000)
        if (data?.length) await cloud.storage.from('photos').remove(data.map((p) => p.path as string))
      }
      await call(owner ? 'delete_company' : 'delete_me', owner ? { p_name: typed.trim() } : {})
      await signOut()
    } catch (e) { setProblem(explain(e)) }
  }
  if (!open) return <button className="textbtn lone danger" onClick={() => setOpen(true)}>{owner ? say('Delete company and account', 'कंपनी आणि खाते हटवा', 'कंपनी और खाता हटाएँ') : say('Delete my account', 'माझे खाते हटवा', 'मेरा खाता हटाएँ')}</button>
  return (
    <div className="pinbox">
      <p className="bad">{owner
        ? say(`This removes every record and login in ${company.name}. It cannot be undone. Type the company name to confirm.`, `${company.name} मधील सर्व नोंदी आणि खाती कायमची हटतील. खात्रीसाठी कंपनीचे नाव लिहा.`, `${company.name} का हर रिकॉर्ड और खाता हमेशा के लिए हट जाएगा। पुष्टि के लिए कंपनी का नाम लिखें।`)
        : say('This removes your login. What you recorded stays with the company.', 'तुमचे खाते हटेल. तुमच्या नोंदी कंपनीकडे राहतील.', 'आपका खाता हटेगा। आपके रिकॉर्ड कंपनी के पास रहेंगे।')}</p>
      {owner && <label className="field"><span>{say('Company name', 'कंपनीचे नाव', 'कंपनी का नाम')}</span><input id="delete-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>}
      {problem && <p className="bad" role="alert">{problem}</p>}
      <button className="btn danger" disabled={owner && typed.trim() !== company.name} onClick={() => void go()}>{say('Delete for good', 'कायमचे हटवा', 'हमेशा के लिए हटाएँ')}</button>
      <button className="textbtn lone" onClick={() => setOpen(false)}>{say('Keep it', 'राहू द्या', 'रहने दें')}</button>
    </div>
  )
}
