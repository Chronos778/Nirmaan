// Everyone the contractor may need to ring: their own workers, suppliers, and people of a trade.
import { useState } from 'react'
import { ITEM_NAME, TRADE_NAME, type Contact } from '../domain/data'
import { Icon } from '../components/Icon'
import * as ops from '../domain/ops'
import { Reach } from '../app/reach'
import { cap, useApp } from '../app/shared'
import { itemWord, say } from '../services/words'
import '../styles/contacts.css'

export type ContactTab = 'workers' | 'supplier' | 'trade'

/** Who the company buys from, on the dashboard: ring them, or add another. */
export function SuppliersCard() {
  const { state, open } = useApp()
  const list = ops.contacts(state).filter((c) => c.kind === 'supplier')
  return (
    <section className="card suppliercard">
      <header>
        <h2>{say('Suppliers', 'पुरवठादार', 'सप्लायर')}</h2>
        {list.length > 3 && <button className="textbtn" onClick={() => open({ kind: 'contacts' })}>{say(`All ${list.length}`, `सर्व ${list.length}`, `सभी ${list.length}`)}</button>}
      </header>
      {list.length ? (
        <ul className="contactlist">
          {list.slice(0, 3).map((c) => (
            <li key={c.id}>
              <p className="ctwho"><b>{c.name}</b><span>{(c.items ?? []).filter((i) => ops.items(state).includes(i)).map((i) => itemWord(i)).join(', ')}</span></p>
              <Reach phone={c.phone} name={c.name} />
            </li>
          ))}
        </ul>
      ) : <p className="soft">{say('Save who you buy from. Supervisors can then call them from site.', 'कोणाकडून खरेदी करता ते जतन करा. सुपरवायझर साईटवरून फोन करू शकतील.', 'जिनसे खरीदते हैं उन्हें सहेजें। सुपरवाइज़र साइट से फ़ोन कर सकेंगे।')}</p>}
      <button className="textbtn" onClick={() => open({ kind: 'contact', as: 'supplier' })}>{say('Add a supplier', 'पुरवठादार जोडा', 'सप्लायर जोड़ें')}</button>
    </section>
  )
}

export function Contacts({ start = 'workers' }: { start?: ContactTab }) {
  const { state, open, role, me } = useApp()
  const office = role !== 'supervisor'
  const [tab, setTab] = useState<ContactTab>(start)
  const [find, setFind] = useState('')
  const text = find.trim().toLowerCase()
  const match = (...words: (string | undefined)[]) => !text || words.some((w) => w?.toLowerCase().includes(text))
  const at = (id: number) => ops.placeName(state, ops.whereIs(state, ops.person(state, id)))
  // People with a number first: they're the ones who can be rung.
  const workers = ops.everyone(state)
    .filter((w) => office || me.sites.includes(ops.whereIs(state, w)))
    .filter((w) => match(w.name, w.phone, TRADE_NAME[w.trade][0], at(w.id)))
    .sort((a, b) => Number(!!b.phone) - Number(!!a.phone) || a.name.localeCompare(b.name))
  const others = ops.contacts(state).filter((c) => c.kind === tab)
    .filter((c) => match(c.name, c.phone, c.work, ...(c.items ?? []).map((i) => ITEM_NAME[i])))
  const about = (c: Contact) => c.kind === 'supplier'
    ? (c.items ?? []).filter((i) => ops.items(state).includes(i)).map((i) => itemWord(i)).join(', ') || say('No material picked', 'साहित्य निवडले नाही', 'सामान नहीं चुना')
    : c.work || say('Trade contact', 'कामाचा संपर्क', 'काम का संपर्क')

  return (
    <div className="contacts">
      <div className="segment" role="group" aria-label={say('Contacts', 'संपर्क', 'संपर्क')}>
        {([['workers', say('Workers', 'कामगार', 'मज़दूर')], ['supplier', say('Suppliers', 'पुरवठादार', 'सप्लायर')], ['trade', say('Other trades', 'इतर कारागीर', 'दूसरे कारीगर')]] as [ContactTab, string][])
          .filter(([id]) => office || id !== 'trade').map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      <label className="search">
        <Icon name="search" />
        <input type="search" value={find} placeholder={say('Name, trade or number', 'नाव, काम किंवा नंबर', 'नाम, काम या नंबर')} aria-label={say('Find a contact', 'संपर्क शोधा', 'संपर्क खोजें')} onChange={(e) => setFind(e.target.value)} />
      </label>
      {(tab === 'supplier' || (office && tab === 'trade')) && (
        <button className="btn go" onClick={() => open({ kind: 'contact', as: tab })}>
          {tab === 'supplier' ? say('Add a supplier', 'पुरवठादार जोडा', 'सप्लायर जोड़ें') : say('Add a contact', 'संपर्क जोडा', 'संपर्क जोड़ें')}
        </button>
      )}
      <ul className="contactlist">
        {tab === 'workers' ? workers.slice(0, 60).map((w) => (
          <li key={w.id}>
            <button className="ctwho" onClick={() => open({ kind: 'person', id: w.id })}><b>{w.name}</b><span>{cap(TRADE_NAME[w.trade][0])}, {at(w.id)}{w.phone && ` · ${w.phone}`}</span></button>
            {w.phone ? <Reach phone={w.phone} name={w.name} />
              : office ? <button className="textbtn" onClick={() => open({ kind: 'editworker', worker: w.id })}>{say('Add number', 'नंबर जोडा', 'नंबर जोड़ें')}</button>
                : <span className="soft">{say('No number', 'नंबर नाही', 'नंबर नहीं')}</span>}
          </li>
        )) : others.map((c) => (
          <li key={c.id}>
            {office ? <button className="ctwho" onClick={() => open({ kind: 'contact', id: c.id, as: c.kind })}><b>{c.name}</b><span>{about(c)} · {c.phone}</span></button>
              : <p className="ctwho"><b>{c.name}</b><span>{about(c)} · {c.phone}</span></p>}
            <Reach phone={c.phone} name={c.name} />
          </li>
        ))}
      </ul>
      {tab === 'workers' && workers.length > 60 && <p className="soft">{say(`Showing 60 of ${workers.length}. Search to find someone.`, `${workers.length} पैकी 60. शोधा.`, `${workers.length} में से 60. खोजें.`)}</p>}
      {tab === 'workers' && !workers.length && <p className="empty">{text ? say('Nobody found.', 'कोणी सापडले नाही.', 'कोई नहीं मिला.') : say('No workers yet.', 'अजून कामगार नाहीत.', 'अभी कोई मज़दूर नहीं.')}</p>}
      {tab !== 'workers' && !others.length && <p className="empty">{text ? say('Nobody found.', 'कोणी सापडले नाही.', 'कोई नहीं मिला.')
        : tab === 'supplier' ? say('No suppliers yet. Add who you buy from, and call them in one tap when stock runs low.', 'अजून पुरवठादार नाहीत.', 'अभी कोई सप्लायर नहीं.')
          : say('No contacts yet. Save electricians, plumbers or transporters you may need.', 'अजून संपर्क नाहीत.', 'अभी कोई संपर्क नहीं.')}</p>}
    </div>
  )
}
