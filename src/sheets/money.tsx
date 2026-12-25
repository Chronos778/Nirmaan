// Scheduled bill settlement/rescheduling, new bills, and site expense dialogs.
import { useState } from 'react'
import { EXPENSE_KINDS, TODAY, type SiteId } from '../data'
import { addDays, daysBetween } from '../dates'
import * as ops from '../ops'
import { Confirm, Pick, SitePick, Stepper, useApp } from '../shared'
import { Digits } from './helpers'

export function Bill() {
  const { state } = useApp()
  const [way, setWay] = useState<'out' | 'in'>('out')
  const [amount, setAmount] = useState(0)
  const [what, setWhat] = useState('')
  const [date, setDate] = useState(addDays(TODAY, 2))
  const [site, setSite] = useState<SiteId | 'none'>('none')
  const inDays = daysBetween(TODAY, date)
  const missing = !amount ? 'Enter an amount first' : what.trim().length < 2 ? 'Say what it is for' : !(inDays >= 0 && inDays <= 90) ? 'Pick a date in the next 90 days' : null
  return (
    <>
      <h2>New bill or payment</h2>
      <Pick label="Which way" value={way} set={setWay} options={[['out', 'We have to pay'], ['in', 'We will be paid']]} />
      <Digits big id="bill-amount" label="Amount in rupees" value={amount} set={setAmount} />
      <label className="field"><span>What is it for?</span><input id="bill-what" value={what} maxLength={40} placeholder={way === 'out' ? 'Crane repair' : 'Slab stage payment'} onChange={(e) => setWhat(e.target.value)} autoComplete="off" /></label>
      <label className="field"><span>Date</span><input id="bill-date" type="date" min={TODAY} max={addDays(TODAY, 90)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <Pick label="Which project" value={site} set={setSite} options={[['none', 'Whole company'], ...ops.sites(state).map((s) => [s.id, s.name] as [SiteId, string])]} />
      <Confirm next={missing ? null : ops.withBill(state, what.trim(), way === 'out' ? -amount : amount, inDays, site === 'none' ? undefined : site)}>
        {missing ?? `Save ${ops.rupees(amount)} ${way === 'out' ? 'to pay' : 'coming in'} ${ops.dateLabel(inDays).replace('Today', 'today')}`}
      </Confirm>
    </>
  )
}


export function Payment({ id: first }: { id?: string }) {
  const { state } = useApp()
  const list = ops.payments(state)
  const [id, setId] = useState(first ?? list[0]?.id ?? 'school')
  const [move, setMove] = useState(2)
  const [mode, setMode] = useState<'move' | 'pay'>('move')
  const row = list.find((r) => r.id === id) ?? list[0]
  const [payAmt, setPayAmt] = useState(() => (row ? Math.abs(row.amount) : 0))
  if (!row) return <><h2>Payment date</h2><p className="soft">No unpaid bills or payments on the list.</p></>
  const day = Math.max(0, row.inDays + move), change = day - row.inDays
  const capped = Math.min(Math.abs(row.amount), Math.max(0, payAmt))
  return (
    <>
      <h2>Payment & settlement</h2>
      <Pick label="Which payment" value={row.id} set={(p) => { setId(p); setMove(2); const found = list.find((x) => x.id === p); setPayAmt(found ? Math.abs(found.amount) : 0) }} options={list.map((c) => [c.id, c.what])} />
      <Pick label="Action" value={mode} set={setMode} options={[['move', 'Change date'], ['pay', row.amount < 0 ? 'Mark paid today' : 'Mark received today']]} />
      {mode === 'move' ? (
        <>
          <Stepper label={row.amount < 0 ? 'We pay' : 'We are paid'} value={day} show={ops.dateLabel(day)} set={(n) => setMove(n - row.inDays)} min={0} max={row.inDays + 14} />
          <p className="soft">{ops.rupees(Math.abs(row.amount))}, was {ops.dateLabel(row.inDays).replace('Today', 'today')}.</p>
          <Confirm next={change ? ops.withLatePayment(state, row.id, change) : null}>{change ? 'Save the new date' : 'No change yet'}</Confirm>
        </>
      ) : (
        <>
          <Digits big id="pay-amount" label={`Amount ${row.amount < 0 ? 'paid' : 'received'} today (max ${ops.rupees(Math.abs(row.amount))})`} value={payAmt} set={setPayAmt} />
          <p className="soft">{capped < Math.abs(row.amount) ? `${ops.rupees(Math.abs(row.amount) - capped)} stays scheduled for ${ops.dateLabel(row.inDays).replace('Today', 'today')}.` : 'Settles the full balance today.'}</p>
          <Confirm next={capped > 0 ? ops.withBillPaid(state, row.id, capped) : null}>{capped > 0 ? `Save ${ops.rupees(capped)} ${row.amount < 0 ? 'paid' : 'received'}` : 'Enter an amount first'}</Confirm>
        </>
      )}
    </>
  )
}

export function Expense({ site: first }: { site?: SiteId }) {
  const { state } = useApp()
  const [site, setSite] = useState<SiteId>(first ?? ops.sites(state)[0].id)
  const [kind, setKind] = useState<string>('Transport')
  const [amount, setAmount] = useState(0)
  return (
    <>
      <h2>Money spent</h2>
      <Digits big id="expense-amount" label="Amount in rupees" value={amount} set={setAmount} />
      <SitePick value={site} set={setSite} />
      <Pick label="Spent on" value={kind} set={setKind} options={EXPENSE_KINDS.map((k) => [k as string, k as string])} />
      <Confirm next={amount ? ops.withExpense(state, site, kind, amount) : null}>{amount ? `Save ${ops.rupees(amount)}` : 'Enter an amount first'}</Confirm>
    </>
  )
}
