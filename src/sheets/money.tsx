// Scheduled bill settlement/rescheduling, new bills, and site expense dialogs.
import { useState } from 'react'
import { EXPENSE_KINDS, TODAY, type SiteId, type Rates, TRADES } from '../domain/data'
import { addDays, daysBetween } from '../domain/dates'
import { Portrait } from '../components/Art'
import { cleanBill, type ReadBill } from '../services/billread'
import { Problem, server } from '../services/cloud'
import { Icon } from '../components/Icon'
import { shrink } from '../services/photos'
import { useLang } from '../services/i18n'
import * as ops from '../domain/ops'
import { Confirm, Pick, SitePick, Stepper, useApp, cap, useSites } from '../app/shared'
import { say, tradeWord } from '../services/words'
import { Digits } from './helpers'
import './money.css'

const expenseLabel = (k: string) => ({
  Transport: say('Transport', 'वाहतूक', 'ट्रांसपोर्ट'),
  Material: say('Material', 'साहित्य', 'सामान'),
  Tools: say('Tools', 'साधने', 'औज़ार'),
  Food: say('Food', 'जेवण', 'खाना'),
  Repair: say('Repair', 'दुरुस्ती', 'मरम्मत'),
  Other: say('Other', 'इतर', 'अन्य'),
}[k] ?? k)

export function Bill() {
  useLang()
  const { state } = useApp()
  const [way, setWay] = useState<'out' | 'in'>('out')
  const [amount, setAmount] = useState(0)
  const [what, setWhat] = useState('')
  const [date, setDate] = useState(addDays(TODAY, 2))
  const [site, setSite] = useState<SiteId | 'none'>('none')
  const [read, setRead] = useState<ReadBill | null>(null)
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState('')
  /** Fills the form from a photo of the bill. Nothing is saved until the person checks it and presses Save. */
  async function scan(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    setBusy(true); setTrouble(''); setRead(null)
    try {
      const got = cleanBill(await server('read-bill', { image: await base64(await shrink(file)) }), TODAY)
      if (!got.amount && !got.what) throw new Problem('unreadable')
      setWay('out'); setRead(got); setAmount(got.amount ?? 0); setWhat(got.what ?? ''); setDate(got.date ?? addDays(TODAY, 2))
    } catch (e) {
      const code = e instanceof Problem ? e.code : ''
      setTrouble(code === 'offline' ? say('No connection. Try again when you have signal, or type it in.', 'नेटवर्क नाही. नंतर पुन्हा प्रयत्न करा किंवा स्वतः भरा.', 'नेटवर्क नहीं है। बाद में फिर कोशिश करें या खुद भरें।')
        : code === 'busy' ? say('Too many scans just now. Wait a minute, or type it in.', 'सध्या खूप स्कॅन झाले. थोडे थांबा किंवा स्वतः भरा.', 'अभी बहुत स्कैन हुए। थोड़ा रुकें या खुद भरें।')
          : code === 'not_set_up' ? say('Bill scanning is not turned on for this server yet. Type the bill in below.', 'बिल स्कॅनिंग सध्या सुरू नाही. खाली स्वतः भरा.', 'बिल स्कैनिंग अभी चालू नहीं है। नीचे खुद भरें।')
            : code === 'not_allowed' ? say('Only the office can scan bills.', 'फक्त ऑफिस बिल स्कॅन करू शकते.', 'सिर्फ़ ऑफ़िस बिल स्कैन कर सकता है।')
              : say("The bill couldn't be read. Take a clearer photo, or type it in.", 'बिल वाचता आले नाही. स्पष्ट फोटो घ्या किंवा स्वतः भरा.', 'बिल पढ़ा नहीं गया। साफ़ फोटो लें या खुद भरें।'))
    }
    setBusy(false)
  }
  const got = (same: boolean | undefined) => (same ? 'got' : undefined)
  const inDays = daysBetween(TODAY, date)
  const missing = !amount ? say('Enter an amount first', 'आधी रक्कम भरा', 'पहले राशि भरें')
    : what.trim().length < 2 ? say('Say what it is for', 'कशासाठी आहे ते लिहा', 'किस काम के लिए है लिखें')
      : !(inDays >= 0 && inDays <= 90) ? say('Pick a date in the next 90 days', 'पुढील 90 दिवसांतील तारीख निवडा', 'अगले 90 दिनों की तारीख चुनें') : null
  return (
    <>
      <h2>{say('New bill or payment', 'नवीन बिल किंवा देयक', 'नया बिल या भुगतान')}</h2>
      <label className="scan"><Icon name="camera" />{busy ? say('Reading the bill…', 'बिल वाचत आहे…', 'बिल पढ़ रहे हैं…') : read ? say('Scan again', 'पुन्हा स्कॅन करा', 'फिर स्कैन करें') : say('Scan a bill', 'बिल स्कॅन करा', 'बिल स्कैन करें')}<input type="file" accept="image/*" disabled={busy} onChange={(e) => void scan(e.currentTarget)} /></label>
      <p className={trouble ? 'scannote bad' : 'scannote'} role="status">{trouble || (read ? say('Read from your photo. Check the green boxes before saving.', 'फोटोवरून भरले आहे. जतन करण्यापूर्वी हिरवे रकाने तपासा.', 'फोटो से भरा गया है। सेव करने से पहले हरे खाने जाँचें।') : '')}</p>
      <Pick label={say('Which way', 'प्रकार', 'प्रकार')} value={way} set={setWay} options={[['out', say('We have to pay', 'द्यायचे आहे', 'देना है')], ['in', say('We will be paid', 'येणे आहे', 'मिलना है')]]} />
      <div className={got(!!read?.amount && read.amount === amount)}><Digits big id="bill-amount" label={say('Amount in rupees', 'रक्कम (रुपये)', 'राशि (रुपये)')} value={amount} set={setAmount} /></div>
      <label className="field"><span>{say('What is it for?', 'कशासाठी आहे?', 'किस काम के लिए?')}</span><input id="bill-what" className={got(!!read?.what && read.what === what)} value={what} maxLength={40} placeholder={way === 'out' ? say('Crane repair', 'क्रेन दुरुस्ती', 'क्रेन मरम्मत') : say('Slab stage payment', 'स्लॅब टप्प्याचे पैसे', 'स्लैब किस्त')} onChange={(e) => setWhat(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>{say('Date', 'तारीख', 'तारीख')}</span><input id="bill-date" className={got(read?.date === date)} type="date" min={TODAY} max={addDays(TODAY, 90)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <Pick label={say('Which project', 'कोणता प्रकल्प', 'कौन सा प्रोजेक्ट')} value={site} set={setSite} options={[['none', say('Whole company', 'संपूर्ण कंपनी', 'पूरी कंपनी')], ...ops.sites(state).map((s) => [s.id, s.name] as [SiteId, string])]} />
      <Confirm next={missing ? null : ops.withBill(state, what.trim(), way === 'out' ? -amount : amount, inDays, site === 'none' ? undefined : site)}>
        {missing ?? say(`Save ${ops.rupees(amount)} ${way === 'out' ? 'to pay' : 'coming in'} ${ops.dateLabel(inDays).replace('Today', 'today')}`, `${ops.rupees(amount)} ${way === 'out' ? 'देणे' : 'येणे'} जतन करा`, `${ops.rupees(amount)} ${way === 'out' ? 'देना' : 'आना'} सेव करें`)}
      </Confirm>
    </>
  )
}

const base64 = (blob: Blob) => new Promise<string>((done, fail) => {
  const reader = new FileReader()
  reader.onload = () => done(String(reader.result).split(',')[1])
  reader.onerror = () => fail(reader.error)
  reader.readAsDataURL(blob)
})

/** Puts the bank balance right when it doesn't match the real one. */
export function BankSheet() {
  useLang()
  const { state } = useApp()
  const was = ops.bankOf(state)
  const [amount, setAmount] = useState(Math.max(0, Math.round(was)))
  return (
    <>
      <h2>{say('In the bank this morning', 'आज सकाळी बँकेत शिल्लक', 'आज सुबह बैंक में')}</h2>
      <p className="soft">{say('Enter what the bank showed before anything was paid today.', 'आज काहीही देण्यापूर्वी बँकेत असलेली रक्कम भरा.', 'आज कुछ भी चुकाने से पहले बैंक की रकम भरें।')}</p>
      <Digits big id="bank-amount" label={say('Balance in rupees', 'शिल्लक (रुपये)', 'बैलेंस (रुपये)')} value={amount} set={setAmount} most={11} />
      <Confirm next={amount !== Math.round(was) ? ops.withBank(state, amount) : null}>{amount !== Math.round(was) ? say(`Save ${ops.rupees(amount)}`, `${ops.rupees(amount)} जतन करा`, `${ops.rupees(amount)} सेव करें`) : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>
    </>
  )
}

/** What each trade is paid. Everything about wages follows from these six numbers. */
export function RatesSheet() {
  useLang()
  const { state } = useApp()
  const was = ops.ratesOf(state)
  const [rates, setRates] = useState<Rates>(was)
  const missing = TRADES.find((t) => !rates[t]), same = TRADES.every((t) => rates[t] === was[t])
  const fares = ops.costsOf(state)
  const [costs, setCosts] = useState(fares)
  const sameCosts = costs.travelShort === fares.travelShort && costs.travelLong === fares.travelLong && costs.tempoTrip === fares.tempoTrip
  return (
    <>
      <h2>{say('Day rates', 'रोजंदारी दर', 'दिहाड़ी दर')}</h2>
      <p className="soft">{say("Rupees for a full day. New rates count for the whole of this week's wages, paid on Saturday. A site's spending on earlier days stays as it was.", 'पूर्ण दिवसाचे रुपये. नवीन दर या आठवड्याच्या संपूर्ण मजुरीला लागू होतील. आधीच्या दिवसांचा खर्च तसाच राहील.', 'पूरे दिन के रुपये। नई दरें इस पूरे हफ़्ते की मज़दूरी पर लागू होंगी। पिछले दिनों का खर्च वही रहेगा।')}</p>
      <ul className="rates">
        {TRADES.map((t) => <li key={t}><span className="who"><Portrait trade={t} /></span><Digits id={`rate-${t}`} label={cap(tradeWord(t))} value={rates[t]} set={(n) => setRates({ ...rates, [t]: n })} most={5} /></li>)}
      </ul>
      <Confirm next={!missing && !same ? ops.withRates(state, rates) : null}>{missing ? say(`Enter a rate for ${tradeWord(missing, true)}`, `${tradeWord(missing, true)} साठी दर भरा`, `${tradeWord(missing, true)} की दर भरें`) : same ? say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं') : say('Save day rates', 'दर जतन करा', 'दरें सेव करें')}</Confirm>
      <h3>{say('Travel and tempo', 'प्रवास आणि टेम्पो', 'यात्रा और टेम्पो')}</h3>
      <Digits id="cost-short" label={say('Fare for a trip up to 30 minutes (₹)', '30 मिनिटांपर्यंतचे भाडे (₹)', '30 मिनट तक का किराया (₹)')} value={costs.travelShort} set={(n) => setCosts({ ...costs, travelShort: n })} most={5} />
      <Digits id="cost-long" label={say('Fare for a longer trip (₹)', 'लांब प्रवासाचे भाडे (₹)', 'लंबी यात्रा का किराया (₹)')} value={costs.travelLong} set={(n) => setCosts({ ...costs, travelLong: n })} most={5} />
      <Digits id="cost-tempo" label={say('One tempo trip (₹)', 'एक टेम्पो फेरी (₹)', 'एक टेम्पो फेरा (₹)')} value={costs.tempoTrip} set={(n) => setCosts({ ...costs, tempoTrip: n })} most={6} />
      <Confirm next={sameCosts ? null : ops.withCosts(state, costs)}>{sameCosts ? say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं') : say('Save costs', 'खर्च जतन करा', 'खर्च सेव करें')}</Confirm>
    </>
  )
}

export function Payment({ id: first }: { id?: string }) {
  useLang()
  const { state } = useApp()
  const list = ops.payments(state)
  const [id, setId] = useState(first ?? list[0]?.id ?? 'school')
  const [move, setMove] = useState(2)
  const [mode, setMode] = useState<'move' | 'pay'>('move')
  const row = list.find((r) => r.id === id) ?? list[0]
  const [payAmt, setPayAmt] = useState(() => (row ? Math.abs(row.amount) : 0))
  if (!row) return <><h2>{say('Payment date', 'देयक तारीख', 'भुगतान तारीख')}</h2><p className="soft">{say('No unpaid bills or payments on the list.', 'यादीत कोणतीही थकीत बिले नाहीत.', 'सूची में कोई बाकी बिल नहीं है।')}</p></>
  const day = Math.max(0, row.inDays + move), change = day - row.inDays
  const capped = Math.min(Math.abs(row.amount), Math.max(0, payAmt))
  return (
    <>
      <h2>{say('Payment & settlement', 'देयक व जमा', 'भुगतान और निपटान')}</h2>
      <Pick label={say('Which payment', 'कोणते देयक', 'कौन सा भुगतान')} value={row.id} set={(p) => { setId(p); setMove(2); const found = list.find((x) => x.id === p); setPayAmt(found ? Math.abs(found.amount) : 0) }} options={list.map((c) => [c.id, c.what])} />
      <Pick label={say('Action', 'कृती', 'काम')} value={mode} set={setMode} options={[['move', say('Change date', 'तारीख बदला', 'तारीख बदलें')], ['pay', row.amount < 0 ? say('Mark paid today', 'आज दिले म्हणून नोंदवा', 'आज चुकाया दर्ज करें') : say('Mark received today', 'आज मिळाले म्हणून नोंदवा', 'आज मिला दर्ज करें')]]} />
      {mode === 'move' ? (
        <>
          <Stepper label={row.amount < 0 ? say('We pay', 'आम्ही देणार', 'हम देंगे') : say('We are paid', 'आम्हाला मिळणार', 'हमें मिलेगा')} value={day} show={ops.dateLabel(day)} set={(n) => setMove(n - row.inDays)} min={0} max={row.inDays + 14} />
          <p className="soft">{ops.rupees(Math.abs(row.amount))}, {say('was', 'आधीची तारीख', 'पहले')} {ops.dateLabel(row.inDays).replace('Today', 'today')}.</p>
          <Confirm next={change ? ops.withLatePayment(state, row.id, change) : null}>{change ? say('Save the new date', 'नवीन तारीख जतन करा', 'नई तारीख सेव करें') : say('No change yet', 'अजून बदल नाही', 'अभी कोई बदलाव नहीं')}</Confirm>
        </>
      ) : (
        <>
          <Digits big id="pay-amount" label={say(`Amount ${row.amount < 0 ? 'paid' : 'received'} today (max ${ops.rupees(Math.abs(row.amount))})`, `आज ${row.amount < 0 ? 'दिलेली' : 'मिळालेली'} रक्कम (कमाल ${ops.rupees(Math.abs(row.amount))})`, `आज ${row.amount < 0 ? 'दी गई' : 'मिली'} राशि (अधिकतम ${ops.rupees(Math.abs(row.amount))})`)} value={payAmt} set={setPayAmt} />
          <p className="soft">{capped < Math.abs(row.amount) ? say(`${ops.rupees(Math.abs(row.amount) - capped)} stays scheduled for ${ops.dateLabel(row.inDays).replace('Today', 'today')}.`, `${ops.rupees(Math.abs(row.amount) - capped)} रक्कम ${ops.dateLabel(row.inDays)} साठी बाकी राहील.`, `${ops.rupees(Math.abs(row.amount) - capped)} राशि ${ops.dateLabel(row.inDays)} के लिए बाकी रहेगी।`) : say('Settles the full balance today.', 'आज पूर्ण रक्कम चुकती होईल.', 'आज पूरा बैलेंस चुक जाएगा।')}</p>
          <Confirm next={capped > 0 ? ops.withBillPaid(state, row.id, capped) : null}>{capped > 0 ? say(`Save ${ops.rupees(capped)} ${row.amount < 0 ? 'paid' : 'received'}`, `${ops.rupees(capped)} ${row.amount < 0 ? 'दिले' : 'मिळाले'} जतन करा`, `${ops.rupees(capped)} ${row.amount < 0 ? 'दिया' : 'मिला'} सेव करें`) : say('Enter an amount first', 'आधी रक्कम भरा', 'पहले राशि भरें')}</Confirm>
        </>
      )}
    </>
  )
}

export function Expense({ site: first }: { site?: SiteId }) {
  useLang()
  const { state } = useApp()
  const all = useSites()
  const [site, setSite] = useState<SiteId>(first ?? all[0].id)
  const [kind, setKind] = useState<string>('Transport')
  const [amount, setAmount] = useState(0)
  return (
    <>
      <h2>{say('Money spent', 'झालेला खर्च', 'हुआ खर्च')}</h2>
      <Digits big id="expense-amount" label={say('Amount in rupees', 'रक्कम (रुपये)', 'राशि (रुपये)')} value={amount} set={setAmount} />
      <SitePick value={site} set={setSite} />
      <Pick label={say('Spent on', 'कशावर खर्च', 'किस पर खर्च')} value={kind} set={setKind} options={EXPENSE_KINDS.map((k) => [k as string, expenseLabel(k as string)])} />
      <Confirm next={amount ? ops.withExpense(state, site, kind, amount) : null}>{amount ? say(`Save ${ops.rupees(amount)}`, `${ops.rupees(amount)} जतन करा`, `${ops.rupees(amount)} सेव करें`) : say('Enter an amount first', 'आधी रक्कम भरा', 'पहले राशि भरें')}</Confirm>
    </>
  )
}
