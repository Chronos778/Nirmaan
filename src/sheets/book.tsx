// Adding and changing contacts and materials.
import { useState } from 'react'
import { ITEMS, ITEM_NAME, TRADES, TRADE_NAME, type Contact, type Item } from '../domain/data'
import * as ops from '../domain/ops'
import { cleanPhone, Reach } from '../app/reach'
import { cap, Pick, useApp } from '../app/shared'
import { itemWord, say } from '../services/words'

export function ContactForm({ id, as, item }: { id?: string; as: Contact['kind']; item?: Item }) {
  const { state, act, back, close } = useApp()
  const old = ops.contacts(state).find((c) => c.id === id)
  const [name, setName] = useState(old?.name ?? '')
  const [phone, setPhone] = useState(old?.phone ?? '')
  const [picked, setPicked] = useState<Item[]>(old?.items ?? (item ? [item] : []))
  const [work, setWork] = useState(old?.work ?? '')
  const [sure, setSure] = useState(false)
  // Opened from one material's page, it is already known what they sell.
  const fixed = !old && item ? item : null
  const [other, setOther] = useState(false), [newName, setNewName] = useState(''), [newUnit, setNewUnit] = useState('')
  const made = newName.trim() && cap(newName.trim())
  const number = cleanPhone(phone)
  const missing = name.trim().length < 2 ? say('Enter a name first', 'आधी नाव लिहा', 'पहले नाम लिखें')
    : !number ? say('Enter a phone number of 10 digits', '10 अंकी फोन नंबर लिहा', '10 अंकों का फ़ोन नंबर लिखें')
      : ops.contacts(state).some((c) => c.id !== id && c.kind === as && c.phone === number) ? say('That number is already saved', 'हा नंबर आधीच आहे', 'यह नंबर पहले से है')
        : as === 'supplier' && other && made.length < 2 ? say('Name the other item', 'दुसऱ्या वस्तूचे नाव लिहा', 'दूसरे सामान का नाम लिखें')
          : as === 'supplier' && other && ops.items(state).some((i) => ITEM_NAME[i].toLowerCase() === made.toLowerCase()) ? say('That item is already a button above', 'ती वस्तू वर आहे', 'वह सामान ऊपर है')
            : as === 'supplier' && other && !newUnit ? say('Pick what it is counted in', 'कशात मोजतात ते निवडा', 'किसमें गिनते हैं, चुनें')
              : as === 'supplier' && !other && !picked.length ? say('Pick what they supply', 'काय पुरवतात ते निवडा', 'क्या देते हैं, चुनें') : null
  const done = () => (back ?? close)()
  const save = () => {
    const contact = { id, kind: as, name: name.trim(), phone: number, ...(as === 'supplier' ? { items: picked } : { work: work.trim() }) }
    act(as === 'supplier' && other ? ops.withSupplierOfNew(state, contact, { name: made, unit: newUnit }) : ops.withContact(state, contact), true)
    done()
  }
  return (
    <>
      <h2>{old ? old.name : as === 'supplier' ? say('New supplier', 'नवीन पुरवठादार', 'नया सप्लायर') : say('New contact', 'नवीन संपर्क', 'नया संपर्क')}</h2>
      {old && <Reach phone={old.phone} name={old.name} />}
      <label className="field"><span>{say('Name or shop', 'नाव किंवा दुकान', 'नाम या दुकान')}</span><input id="contact-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>{say('Phone number', 'फोन नंबर', 'फ़ोन नंबर')}</span><input id="contact-phone" type="tel" inputMode="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></label>
      {as === 'supplier' && fixed ? (
        <p className="soft">{say(`Supplies ${ITEM_NAME[fixed].toLowerCase()}.`, `${ITEM_NAME[fixed]} पुरवतात.`, `${ITEM_NAME[fixed]} देते हैं।`)}</p>
      ) : as === 'supplier' ? (
        <>
          <fieldset className="pick"><legend>{say('What do they supply?', 'काय पुरवतात?', 'क्या देते हैं?')}</legend>
            {ops.items(state).map((i) => <button key={i} type="button" aria-pressed={picked.includes(i)} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}>{ITEM_NAME[i]}</button>)}
            <button type="button" aria-pressed={other} onClick={() => setOther(!other)}>{say('+ Other', '+ इतर', '+ अन्य')}</button>
          </fieldset>
          {other && (
            <>
              <label className="field"><span>{say('Item name', 'वस्तूचे नाव', 'सामान का नाम')}</span><input id="contact-item" value={newName} maxLength={30} placeholder="Sand, tiles, paint" onChange={(e) => setNewName(e.target.value)} autoComplete="off" /></label>
              <Pick label={say('Counted in', 'कशात मोजतात', 'किसमें गिनते हैं')} value={newUnit} set={setNewUnit} options={UNITS.map((u) => [u, u])} />
            </>
          )}
        </>
      ) : (
        <>
          <Pick label={say('What do they do?', 'काय काम करतात?', 'क्या काम करते हैं?')} value={work} set={setWork} options={[...TRADES.filter((t) => t !== 'helper').map((t) => [cap(TRADE_NAME[t][0]), cap(TRADE_NAME[t][0])] as [string, string]), ['Transport', say('Transport', 'वाहतूक', 'ढुलाई')], ['Labour contractor', say('Labour contractor', 'कामगार ठेकेदार', 'लेबर ठेकेदार')]]} />
          <label className="field"><span>{say('Or type it', 'किंवा लिहा', 'या लिखें')}</span><input id="contact-work" value={work} maxLength={40} onChange={(e) => setWork(e.target.value)} autoComplete="off" /></label>
        </>
      )}
      <button className="btn go" disabled={!!missing} onClick={save}>{missing ?? say('Save', 'जतन करा', 'सहेजें')}</button>
      {old && <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => { if (!sure) return setSure(true); act(ops.withContact(state, { ...old, removed: true }), true); done() }}>
        {sure ? say(`Tap again to remove ${old.name}`, 'काढण्यासाठी पुन्हा दाबा', 'हटाने के लिए फिर दबाएँ') : say('Remove', 'काढा', 'हटाएँ')}</button>}
    </>
  )
}

const UNITS = ['bags', 'kg', 'pieces', 'litres', 'loads', 'tonnes', 'boxes', 'metres']

export function MaterialForm({ id }: { id?: string }) {
  const { state, act, back, close } = useApp()
  const old = ops.materials(state).find((m) => m.id === id)
  const [name, setName] = useState(old?.name ?? '')
  const [unit, setUnit] = useState(old?.unit ?? '')
  const [sure, setSure] = useState(false)
  const [seller, setSeller] = useState('')
  const [phone, setPhone] = useState('')
  const number = cleanPhone(phone)
  const supplied = !old && !!(seller.trim() || phone.trim())
  const title = name.trim() && cap(name.trim())
  const taken = [...ITEMS.map((i) => ITEM_NAME[i]), ...ops.materials(state).filter((m) => m.id !== id).map((m) => m.name)].some((n) => n.toLowerCase() === title.toLowerCase())
  const missing = title.length < 2 ? say('Enter a name first', 'आधी नाव लिहा', 'पहले नाम लिखें')
    : taken ? say('That material is already there', 'हे साहित्य आधीच आहे', 'यह सामान पहले से है')
      : !unit.trim() ? say('Pick what it is counted in', 'कशात मोजतात ते निवडा', 'किसमें गिनते हैं, चुनें')
        : supplied && seller.trim().length < 2 ? say("Enter the supplier's name", 'पुरवठादाराचे नाव लिहा', 'सप्लायर का नाम लिखें')
          : supplied && !number ? say("Enter the supplier's phone number", 'पुरवठादाराचा फोन नंबर लिहा', 'सप्लायर का फ़ोन नंबर लिखें') : null
  const done = () => (back ?? close)()
  // The material and who sells it are saved together, with one undo.
  const save = () => {
    const material = { name: title, unit: unit.trim() }
    const next = supplied ? ops.withSupplied(state, material, { name: seller.trim(), phone: number }) : ops.withMaterial(state, { id, ...material })
    act(next, true)
    done()
  }
  return (
    <>
      <h2>{old ? old.name : say('New material', 'नवीन साहित्य', 'नया सामान')}</h2>
      <label className="field"><span>{say('Name', 'नाव', 'नाम')}</span><input id="material-name" value={name} maxLength={30} placeholder="Sand, tiles, paint" onChange={(e) => setName(e.target.value)} autoComplete="off" /></label>
      <Pick label={say('Counted in', 'कशात मोजतात', 'किसमें गिनते हैं')} value={unit} set={setUnit} options={UNITS.map((u) => [u, u])} />
      <label className="field"><span>{say('Or type it', 'किंवा लिहा', 'या लिखें')}</span><input id="material-unit" value={unit} maxLength={12} onChange={(e) => setUnit(e.target.value)} autoComplete="off" /></label>
      {!old && (
        <>
          <p className="soft">{say('Who supplies it? Optional. The office and site supervisors can call or message them.', 'कोण पुरवतो? ऐच्छिक. ऑफिस आणि सुपरवायझर त्यांना फोन करू शकतात.', 'कौन देता है? वैकल्पिक। ऑफ़िस और सुपरवाइज़र उन्हें फ़ोन कर सकते हैं।')}</p>
          <label className="field"><span>{say('Supplier name or shop', 'पुरवठादार किंवा दुकान', 'सप्लायर या दुकान')}</span><input id="material-seller" value={seller} maxLength={60} onChange={(e) => setSeller(e.target.value)} autoComplete="off" /></label>
          <label className="field"><span>{say('Supplier phone', 'पुरवठादाराचा फोन', 'सप्लायर का फ़ोन')}</span><input id="material-phone" type="tel" inputMode="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></label>
        </>
      )}
      <button className="btn go" disabled={!!missing} onClick={save}>{missing ?? say('Save', 'जतन करा', 'सहेजें')}</button>
      {old && <button className={`textbtn lone danger ${sure ? 'sure' : ''}`} onClick={() => { if (!sure) return setSure(true); act(ops.withMaterial(state, { ...old, removed: true }), true); done() }}>
        {sure ? say(`Tap again. ${old.name} and its stock leave every site.`, 'काढण्यासाठी पुन्हा दाबा', 'हटाने के लिए फिर दबाएँ') : say('Remove this material', 'साहित्य काढा', 'सामान हटाएँ')}</button>}
    </>
  )
}

/** Who to ring for a material, with the order already written. */
export function Suppliers({ item, message }: { item: Item; message?: string }) {
  const { state, open } = useApp()
  const list = ops.suppliersOf(state, item)
  return (
    <section className="part suppliers">
      <h3>{say('Suppliers', 'पुरवठादार', 'सप्लायर')}</h3>
      {list.length ? <ul className="contactlist">{list.map((c) => <li key={c.id}><p className="ctwho"><b>{c.name}</b><span>{c.phone}</span></p><Reach phone={c.phone} name={c.name} message={message} /></li>)}</ul>
        : <p className="soft">{say(`No supplier saved for ${itemWord(item).toLowerCase()}.`, `${itemWord(item)} साठी पुरवठादार नाही.`, `${itemWord(item)} के लिए कोई सप्लायर नहीं।`)}</p>}
      <button className="textbtn" onClick={() => open({ kind: 'contact', as: 'supplier', item })}>{say('Add a supplier', 'पुरवठादार जोडा', 'सप्लायर जोड़ें')}</button>
    </section>
  )
}
