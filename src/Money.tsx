import { RULES, TODAY, toPayday } from './data'
import * as ops from './ops'
import { Icon } from './Icon'
import { useApp } from './shared'

const todayParts = () => {
  const [y, m, d] = TODAY.split('-').map(Number)
  return { weekday: new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short' }), day: d }
}

/** 31,550 as 31.6k and 7,85,000 as 7.85L, for tight spots. */
const brief = (n: number) => {
  const a = Math.abs(n)
  return `${n < 0 ? '−' : ''}${a >= 1e5 ? `${(a / 1e5).toFixed(2)}L` : `${(a / 1e3).toFixed(a < 1e4 ? 1 : 0)}k`}`
}

export function CashSteps() {
  const { state, open } = useApp()
  const { rows, lowest } = ops.cashbook(state)
  const bank = ops.bankOf(state)
  const top = Math.max(1, bank, ...rows.map((r) => r.balance))
  const steps = [{ id: 'bank', inDays: 0, day: 'Today', what: 'In the bank', amount: 0, balance: bank }, ...rows]
  const short: Record<string, string> = { bank: 'Bank', wages: 'Wages', moves: 'Travel', spent: 'Spent' }
  return (
    <>
      <div className="cashchart" role="img" aria-label={`Cash left after each payment. Lowest is ${ops.rupees(lowest.balance)}, ${lowest.day}.`}>
        {steps.map((r) => (
          <div key={r.id} className={`${r.id === lowest.id ? 'lowest' : ''} ${r.balance < 0 ? 'under' : ''}`}>
            <span>{brief(r.balance)}</span>
            <i style={{ height: `${Math.max(3, (Math.max(0, r.balance) / top) * 100)}%` }} />
            <small>{short[r.id] ?? r.day.split(' ').slice(-2).join(' ')}</small>
          </div>
        ))}
      </div>
      <ol className="steps">
        {steps.map((r) => {
          const bill = ops.payments(state).some((c) => c.id === r.id)
          const [weekday, date, month] = r.day.split(' ')
          const body = (
            <>
              <span className="day">{date ? <>{month ?? weekday}<b>{date}</b></> : <>{todayParts().weekday}<b>{todayParts().day}</b></>}</span>
              <span><b>{r.what}</b>{r.amount !== 0 ? <em className={r.amount > 0 ? 'ok' : ''}>{r.amount > 0 ? '+' : ''}{ops.rupees(r.amount)}</em> : r.id === 'bank' ? 'This morning. Tap to correct' : 'Nothing due'}</span>
              <strong>{ops.rupees(r.balance)}</strong>
            </>
          )
          return (
            <li key={r.id} className={r.id === lowest.id || r.balance < 0 ? 'lowest' : ''}>
              {bill || r.id === 'bank' ? <button onClick={() => open(bill ? { kind: 'payment', id: r.id } : { kind: 'bank' })}>{body}</button> : <div>{body}</div>}
            </li>
          )
        })}
      </ol>
    </>
  )
}

/** Shown when the money runs out, with the one bill that would fix it if moved. */
export function CashAlert() {
  const { state, act } = useApp()
  const { first, lowest } = ops.cashbook(state)
  if (!first) return null
  const fix = ops.billToDelay(state)
  return (
    <div className="fix">
      <strong>Cash runs out on {first.day}</strong>
      <p>{ops.rupees(-first.balance)} short.{lowest !== first && ` By ${lowest.day} it's ${ops.rupees(-lowest.balance)}, unless more money comes in.`}</p>
      {fix ? <button className="btn go" onClick={() => act(fix.after)}>Pay {fix.bill.what.toLowerCase()} on {ops.dateLabel(fix.until)}<span>After the client's money arrives</span></button>
        : <p>Moving one bill isn't enough. Ask a client to pay early.</p>}
    </div>
  )
}

export function Money() {
  const { state, open } = useApp()
  const { lowest } = ops.cashbook(state), rates = ops.ratesOf(state)
  const all = ops.everyone(state)
  const wages = ops.places(state).map((p) => ({ p, due: all.filter((w) => ops.whereIs(state, w) === p).reduce((n, w) => n + ops.weekPay(state, w), 0) }))
  const most = Math.max(1, ...wages.map((w) => w.due))
  const expenses = state.flatMap((a) => (a.expense ? [a.expense] : []))
  return (
    <>
      <div className="band cashband">
        <p className={ops.cashToday(state) < 0 ? 'bad' : ''}><span>{ops.cashToday(state) < 0 ? 'Short today' : 'Left after today'}</span><b>{ops.rupees(ops.cashToday(state))}</b></p>
        <p className={lowest.balance < 0 ? 'bad' : ''}><span>{lowest.balance < 0 ? 'Short' : 'Lowest'}, {lowest.day}</span><b>{ops.rupees(lowest.balance)}</b></p>
        <button className="onsea" onClick={() => open({ kind: 'expense' })}><Icon name="plus" />Expense</button>
      </div>
      <div className="paper">
      <CashAlert />
      <section className="block">
        <h2>Cash after each payment</h2>
        <CashSteps />
        <button className="textbtn lone" onClick={() => open({ kind: 'bill' })}>Add a bill or a payment coming in</button>
      </section>
      <section className="block">
        <h2>{toPayday() ? 'Wages earned this week' : 'Wages to pay today'} <b>{ops.rupees(ops.weeklyWages(state))}</b></h2>
        <ul className="bars">
          {wages.map(({ p, due }) => (
            <li key={p}><span>{p === 'camp' ? 'Camp' : ops.site(state, p).name}</span><i><u style={{ width: `${(due / most) * 100}%` }} /></i><b>{ops.rupees(due)}</b></li>
          ))}
        </ul>
        <button className="textbtn lone" onClick={() => open({ kind: 'rates' })}>Day rates, {ops.rupees(Math.min(...Object.values(rates)))} to {ops.rupees(Math.max(...Object.values(rates)))}</button>
      </section>
      <section className="block across">
        <h2>Client money against spending</h2>
        <ul className="funds">
          {ops.sites(state).map((s) => {
            const p = ops.project(state, s.id)
            return (
              <li key={s.id}>
                <p><strong>{s.name}</strong><span className={p.ownMoney ? 'bad' : 'soft'}>{p.ownMoney ? `${ops.crore(p.ownMoney)} is ours` : `${ops.crore(p.received - p.spent)} in hand`}</span></p>
                <div className="lane2">
                  <i className="got" style={{ width: `${Math.min(100, (p.received / s.budget) * 100)}%` }} />
                  <i className={`out ${p.ownMoney ? 'too' : ''}`} style={{ width: `${Math.min(100, p.spentPct)}%` }} />
                </div>
                <small>Received {ops.crore(p.received)}, spent {ops.crore(p.spent)} ({ops.rupees(p.today)} today{p.committed > 0 ? `, ${ops.rupees(p.committed)} upcoming bills` : ''}), budget {ops.crore(s.budget)}</small>
              </li>
            )
          })}
        </ul>
      </section>
      {expenses.length > 0 && (
        <section className="block">
          <h2>Site expenses today</h2>
          {expenses.map((e, i) => <p className="line" key={i}><span>{e.kind}, {ops.site(state, e.site).name}</span><b>{ops.rupees(e.amount)}</b></p>)}
        </section>
      )}
      <details className="how">
        <summary>How these numbers are worked out</summary>
        <p>Wages are paid on Saturday: days worked this week times the day rate you set for the trade. Half day counts as 0.5 day, absent as 0, and overtime hours pay 1.5× the hourly rate (day rate ÷ 8).</p>
        <p>Next week's wages assume everyone works all {RULES.workWeek} days. The forecast runs to the Saturday after this one, or to the last payment on the list, and counts every payday on the way. Money due the same day goes out before it comes in.</p>
        <p>A project's spending is what was recorded up to last night, plus today's pay for the people working there and any other cost added today. People at the camp are paid by the company, not a project.</p>
        <p>Moving a worker costs {ops.rupees(RULES.travelShort)} for up to 30 minutes by train and {ops.rupees(RULES.travelLong)} beyond that. A worker covering a better-paid trade gets that trade's rate for the day.</p>
        <p>Sending stock costs one tempo trip, {ops.rupees(RULES.tempoTrip)}. Expenses, moves and trips are added to the site that receives them.</p>
        <p>Finishing cost assumes the rest of the work costs the same per percent as the work done so far.</p>
      </details>
      </div>
    </>
  )
}
