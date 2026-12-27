import { useEffect, useRef, useState } from 'react'
import { useApp } from '../app/shared'
import { useLang } from '../services/i18n'
import { Icon } from '../components/Icon'
import { botWords, examples, reply, type Access, type Pending } from '../services/whatsapp'
import type { State } from '../domain/ops'
import './whatsapp.css'

const number = import.meta.env.VITE_WHATSAPP_NUMBER ?? ''

export function WhatsAppSheet() {
  const { role, me } = useApp()
  const lang = useLang()
  const site = role === 'supervisor' ? me.sites : '*'
  return <Practice key={JSON.stringify([site, lang])} access={{ site, lang }} />
}

function Practice({ access }: { access: Access }) {
  const { state } = useApp()
  const t = botWords(access.lang)
  // Keep a snapshot for practice. Never call commit, even when the user confirms.
  const [sandbox, setSandbox] = useState<State>(state)
  const [pending, setPending] = useState<Pending>()
  const [input, setInput] = useState('')
  const [chat, setChat] = useState<{ message: string; answer: string }[]>([])
  const log = useRef<HTMLDivElement>(null)
  const suggestions = examples(sandbox, access)
  const options = pending ? [t.yes + ' ' + pending.code, t.no] : suggestions
  useEffect(() => {
    const el = log.current
    const last = el?.lastElementChild
    if (!el || !last) return
    // A long roster starts with the first worker, a short answer stays by the input.
    el.scrollTop = el.scrollHeight - Math.max(el.clientHeight, last.clientHeight + 24)
  }, [chat])

  function send(message: string) {
    if (!message.trim()) return
    const result = reply(sandbox, access, message, sandbox.length, pending)
    if (result.save) setSandbox([...sandbox, result.save])
    setPending(result.pending)
    setChat([...chat.slice(-19), { message, answer: result.text }])
    setInput('')
  }
  function reset() {
    setSandbox(state)
    setChat([])
    setPending(undefined)
    setInput('')
  }

  return <>
    <h2>{t.title}</h2>
    <section className="wa-practice">
      <div className="wa-note">
        <p>{t.intro}</p>
        {chat.length > 0 && <button className="textbtn" onClick={reset}>{t.reset}</button>}
      </div>
      <div ref={log} className="wa-chat" role="log" aria-label={t.title}>
        {chat.length === 0 && <div className="wa-answer"><b>Nirmaan</b>{reply(sandbox, access, suggestions[0], sandbox.length).text}</div>}
        {chat.map(({ message, answer }, i) =>
          <div className="wa-turn" key={i}>
            <div className="wa-message">{message}</div>
            <div className="wa-answer"><b>Nirmaan</b>{answer}</div>
          </div>)}
      </div>
      <div className="wa-options" aria-label={t.try}>
        {options.map(option => <button key={option} disabled={!!input.trim()} onClick={() => send(option)}>{option}</button>)}
      </div>
      <form onSubmit={e => { e.preventDefault(); send(input) }}>
        <input value={input} autoComplete="off" enterKeyHint="send" maxLength={256} aria-label={t.input} placeholder={t.input}
          onChange={e => setInput(e.target.value)} />
        <button type="submit" disabled={!input.trim()} className="btn" aria-label={t.send}><Icon name="go" /></button>
      </form>
      {/^[1-9]\d{6,14}$/.test(number) && <a className="textbtn" target="_blank" rel="noopener noreferrer"
        href={'https://wa.me/' + number + '?text=' + encodeURIComponent(t.help)}>{t.open} ↗</a>}
    </section>
  </>
}
