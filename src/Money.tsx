import { CASH, DAY_RATE, PLACES, RULES, SITES } from './data'
import * as ops from './ops'
import { Icon } from './Icon'
import { useApp } from './shared'

export function CashSteps() {
  const { state, open } = useApp()
  const { rows, lowest } = ops.cashbook(state)
  const top = Math.max(CASH.bank, ...rows.map((r) => r.balance))
  const steps = [{ id: 'bank', day: 'Today', what: 'In the bank', amount: 0, balance: CASH.bank }, ...rows]
  return (
    <ol className="steps">
      {steps.map((r) => {
        const bill = CASH.coming.some((c) => c.id === r.id)
        const body = (
          <>
            <span><b>{r.what}</b>{r.day}{r.amount !== 0 && `, ${r.amount > 0 ? '+' : ''}${ops.rupees(r.amount)}`}</span>
            <strong>{ops.rupees(r.balance)}</strong>
            <i style={{ width: `${Math.max(0.8, (Math.max(0, r.balance) / top) * 100)}%` }} />
          </>
        )
        return (
          <li key={r.id} className={r.id === lowest.id ? 'lowest' : ''}>
            {bill ? <button onClick={() => open({ kind: 'payment', id: r.id })}>{body}</button> : <div>{body}</div>}
          </li>
        )
      })}
    </ol>
  )
}

/** Shown when the money runs out, with the one bill that would fix it if moved. */
export function CashAlert() {
  const { state, act } = useApp()
  const { lowest } = ops.cashbook(state)
  if (lowest.balance >= 0) return null
  const fix = ops.billToDelay(state)
  return (
    <div className="fix">
      <strong>Cash runs out on {lowest.day}</strong>
      <p>{ops.rupees(-lowest.balance)} short.</p>
      {fix ? <button className="btn go" onClick={() => act(fix.after)}>Pay {fix.bill.what.toLowerCase()} on {ops.dateLabel(fix.until)}<span>After the client's money arrives</span></button>
        : <p>Moving one bill isn't enough. Ask a client to pay early.</p>}
    </div>
  )
}

export function Money() {
  const { state, open } = useApp()
  const { lowest } = ops.cashbook(state)
  const all = ops.everyone(state)
  const wages = PLACES.map((p) => ({ p, due: all.filter((w) => w.place === p).reduce((n, w) => n + ops.weekPay(state, w), 0) }))
  const most = Math.max(...wages.map((w) => w.due))
  const expenses = state.flatMap((a) => (a.expense ? [a.expense] : []))
  return (
    <>
      <div className="band">
        <p className="figure"><b>{ops.rupees(Math.abs(lowest.balance))}</b><span>{lowest.balance < 0 ? 'short' : 'lowest cash'}<br />on {lowest.day}</span></p>
        <button className="onsea" onClick={() => open({ kind: 'expense' })}><Icon name="plus" />Expense</button>
      </div>
      <div className="paper">
      <CashAlert />
      <section className="block">
        <h2>Cash coming up</h2>
        <CashSteps />
      </section>
      <section className="block">
        <h2>Wages to pay today <b>{ops.rupees(ops.weeklyWages(state))}</b></h2>
        <ul className="bars">
          {wages.map(({ p, due }) => (
            <li key={p}><span>{p === 'camp' ? 'Camp' : ops.site(p).name}</span><i><u style={{ width: `${(due / most) * 100}%` }} /></i><b>{ops.rupees(due)}</b></li>
          ))}
        </ul>
      </section>
      <section className="block across">
        <h2>Client money against spending</h2>
        <ul className="funds">
          {SITES.map((s) => {
            const p = ops.project(state, s.id)
            return (
              <li key={s.id}>
                <p><strong>{s.name}</strong><span className={p.ownMoney ? 'bad' : 'soft'}>{p.ownMoney ? `${ops.crore(p.ownMoney)} is ours` : `${ops.crore(s.received - p.spent)} in hand`}</span></p>
                <div className="lane2">
                  <i className="got" style={{ width: `${(s.received / s.budget) * 100}%` }} />
                  <i className={`out ${p.ownMoney ? 'too' : ''}`} style={{ width: `${Math.min(100, p.spentPct)}%` }} />
                </div>
                <small>Received {ops.crore(s.received)}, spent {ops.crore(p.spent)}, budget {ops.crore(s.budget)}</small>
              </li>
            )
          })}
        </ul>
      </section>
      {expenses.length > 0 && (
        <section className="block">
          <h2>Site expenses today</h2>
          {expenses.map((e, i) => <p className="line" key={i}><span>{e.kind}, {ops.site(e.site).name}</span><b>{ops.rupees(e.amount)}</b></p>)}
        </section>
      )}
      <details className="how">
        <summary>How these numbers are worked out</summary>
        <p>Wages are days worked this week times the day rate, from {ops.rupees(DAY_RATE.helper)} for a helper to {ops.rupees(DAY_RATE.electrician)} for an electrician. Someone marked absent today loses today's pay.</p>
        <p>Moving a worker costs {ops.rupees(RULES.travelShort)} for up to 30 minutes by train and {ops.rupees(RULES.travelLong)} beyond that. A worker covering a better-paid trade gets that trade's rate for the day.</p>
        <p>Sending stock costs one tempo trip, {ops.rupees(RULES.tempoTrip)}. Expenses, moves and trips are added to the site that receives them.</p>
        <p>Finishing cost assumes the rest of the work costs the same per percent as the work done so far.</p>
      </details>
      </div>
    </>
  )
}
