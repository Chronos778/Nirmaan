import { useState } from 'react'
import { RULES, TODAY, toPayday } from '../domain/data'
import { useT } from '../services/i18n'
import { dayLabel, dayName, monthShort, phrase, say, shortDate } from '../services/words'
import { addDays } from '../domain/dates'
import { downloadFile, exportPayrollCsv } from '../services/dataio'
import * as ops from '../domain/ops'
import { Icon } from '../components/Icon'
import { useApp } from '../app/shared'

type MoneyTab = 'cashflow' | 'sites' | 'wages' | 'history'

/** Every payment and receipt on record, newest first, with who entered it. */
function History() {
  const { state } = useApp()
  const rows = ops.ledger(state)
  const total = (sign: number) => ops.rupees(Math.abs(rows.reduce((n, r) => n + (Math.sign(r.amount) === sign ? r.amount : 0), 0)))
  return (
    <section className="block moneyblock">
      <h2>{say('Every payment', 'प्रत्येक व्यवहार', 'हर लेन-देन')}</h2>
      {!rows.length ? <p className="soft emptyline">{say('Nothing paid or received yet. Each expense, trip, bill and wage payment is listed here.', 'अजून कोणताही व्यवहार नाही. प्रत्येक खर्च, बिल आणि मजुरी येथे दिसेल.', 'अभी कोई लेन-देन नहीं। हर खर्च, बिल और मज़दूरी यहाँ दिखेगी।')}</p> : <>
        <p className="line"><span>{say('Paid out', 'दिले', 'दिए')} <b>{total(-1)}</b></span><span>{say('Received', 'मिळाले', 'मिले')} <b className="ok">{total(1)}</b></span></p>
        <div className="ledger" tabIndex={0}>
          {rows.map((r, i) => (
            <p className="line" key={i}>
              <span>{phrase(r.what)}<small>{[r.date === TODAY ? dayLabel(0) : `${dayName(r.date)} ${shortDate(r.date)}`, r.site, r.by && say(`by ${r.by}`, `${r.by} यांनी`, `${r.by} ने`)].filter(Boolean).join(' · ')}</small></span>
              <b className={r.amount > 0 ? 'ok' : ''}>{r.amount > 0 ? '+' : '−'}{ops.rupees(Math.abs(r.amount))}</b>
            </p>
          ))}
        </div>
      </>}
    </section>
  )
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
  // The lowest point is only a problem, and only red, when the money runs out.
  const isLow = (r: { id: string; balance: number }) => r.id === lowest.id && r.balance < 0
  const top = Math.max(1, bank, ...rows.map((r) => r.balance))
  const steps = [{ id: 'bank', inDays: 0, day: 'Today', what: 'In the bank', amount: 0, balance: bank }, ...rows]
  const short: Record<string, string> = { bank: say("Bank", 'बँक', 'बैंक'), wages: say("Wages", 'मजुरी', 'मज़दूरी'), moves: say("Travel", 'प्रवास', 'सफ़र'), spent: say("Spent", 'खर्च', 'खर्च') }
  return (
    <>
      <div className="cashflowgrid">
        <div className="cashchart" role="img" aria-label={`Cash left after each payment. Lowest is ${ops.rupees(lowest.balance)}, ${lowest.day}.`}>
          {steps.map((r) => (
            <div key={r.id} className={`${isLow(r) ? 'lowest' : ''} ${r.balance < 0 ? 'under' : ''}`}>
              <span>{brief(r.balance)}</span>
              <i style={{ height: `${Math.max(3, (Math.max(0, r.balance) / top) * 100)}%` }} />
              <small>{short[r.id] ?? (r.inDays > 7 ? dayLabel(r.inDays).split(' ').slice(-2).join(' ') : dayLabel(r.inDays))}</small>
            </div>
          ))}
        </div>
        <ol className="steps">
          {steps.map((r) => {
            const bill = ops.payments(state).some((c) => c.id === r.id)
            const date = addDays(TODAY, r.inDays)
            const body = (
              <>
                <span className="day">{r.inDays > 7 ? monthShort(date.slice(0, 7)) : dayName(date)}<b>{Number(date.slice(8))}</b></span>
                <span>
                  <b>{phrase(r.what)}</b>
                  {r.amount !== 0 ? (
                    <em className={r.amount > 0 ? 'ok' : ''}>
                      {r.amount > 0 ? '+' : ''}{ops.rupees(r.amount)}
                      {bill && <small className="stephint">{say('Move or pay', 'तारीख बदला / भरा', 'तारीख बदलें / भरें')}</small>}
                    </em>
                  ) : r.id === 'bank' ? say("This morning. Tap to correct", 'आज सकाळी. बदलण्यासाठी दाबा', 'आज सुबह। बदलने के लिए दबाएं') : say("Nothing due", 'काही देणे नाही', 'कुछ बाकी नहीं')}
                </span>
                <strong>{ops.rupees(r.balance)}</strong>
              </>
            )
            return (
              <li key={r.id} className={isLow(r) || r.balance < 0 ? 'lowest' : ''}>
                {bill || r.id === 'bank' ? <button onClick={() => open(bill ? { kind: 'payment', id: r.id } : { kind: 'bank' })}>{body}</button> : <div>{body}</div>}
              </li>
            )
          })}
        </ol>
      </div>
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
      <strong>{say(`Cash runs out on ${first.day}`, `${dayLabel(first.inDays)} ला पैसे संपतील`, `${dayLabel(first.inDays)} को पैसे ख़त्म होंगे`)}</strong>
      <p>{ops.rupees(-first.balance)} short.{lowest !== first && ` By ${lowest.day} it's ${ops.rupees(-lowest.balance)}, unless more money comes in.`}</p>
      <p className="soft">{ops.cashWhy(state)}</p>
      {fix ? <button className="btn go" onClick={() => act(fix.after)}>{say(`Pay ${fix.bill.what.toLowerCase()} on ${ops.dateLabel(fix.until)}`, `${fix.bill.what} ${ops.dateLabel(fix.until)} रोजी द्या`, `${fix.bill.what} ${ops.dateLabel(fix.until)} को दें`)}<span>{say("After the client's money arrives", "क्लायंटचे पैसे आल्यावर", "ग्राहक का पैसा आने के बाद")}</span></button>
        : <p>{say("Moving one bill isn't enough. Ask a client to pay early.", "एक बिल पुढे ढकलून भागणार नाही. क्लायंटला लवकर पैसे द्यायला सांगा.", "एक बिल आगे बढ़ाना काफ़ी नहीं। ग्राहक से जल्दी भुगतान माँगें।")}</p>}
    </div>
  )
}

export function Money() {
  const { state, open } = useApp()
  const t = useT()
  const [tab, setTab] = useState<MoneyTab>('cashflow')
  const { rows, lowest, first } = ops.cashbook(state), rates = Object.values(ops.ratesOf(state))
  const horizon = rows.at(-1)?.inDays ?? 7
  const all = ops.everyone(state)
  const wages = ops.places(state).filter((p) => p !== 'camp' || ops.headcount(state, p) > 0).map((p) => ({
    p,
    due: all.filter((w) => ops.whereIs(state, w) === p).reduce((n, w) => n + ops.weekPay(state, w), 0),
    count: all.filter((w) => ops.whereIs(state, w) === p).length,
  }))
  const most = Math.max(1, ...wages.map((w) => w.due))
  const expenses = state.flatMap((a) => (a.expense ? [a.expense] : []))
  const cashNow = ops.cashToday(state)

  return (
    <>
      <div className="band cashband">
        <p className={cashNow < 0 ? 'bad' : ''}><span>{cashNow < 0 ? t('ShortToday') : t('LeftAfterToday')}</span><b>{ops.rupees(cashNow)}</b></p>
        <p className={lowest.balance < 0 ? 'bad' : ''}><span>{t('Lowest')}, {dayLabel(lowest.inDays)}</span><b>{ops.rupees(lowest.balance)}</b></p>
        <button className="onsea" onClick={() => open({ kind: 'expense' })}><Icon name="plus" />{t('Expense')}</button>
      </div>
      <div className="paper moneyview">
        <div className="moneytoolbar">
          <div className="moneytop">
            <div className="segment moneyseg" role="group" aria-label="Money views">
              <button aria-pressed={tab === 'cashflow'} onClick={() => setTab('cashflow')}>{t('Cashflow')}</button>
              <button aria-pressed={tab === 'sites'} onClick={() => setTab('sites')}>{t('Sites')}</button>
              <button aria-pressed={tab === 'wages'} onClick={() => setTab('wages')}>{t('Wages')}</button>
              <button aria-pressed={tab === 'history'} onClick={() => setTab('history')}>{say('History', 'इतिहास', 'इतिहास')}</button>
            </div>
            <span className={`runwaypill ${first ? 'bad' : 'ok'}`}>
              {first ? say(`Short on ${first.day}`, `${dayLabel(first.inDays)} ला कमी`, `${dayLabel(first.inDays)} को कमी`) : say(`Safe for ${horizon} days`, `${horizon} दिवस सुरक्षित`, `${horizon} दिन सुरक्षित`)}
            </span>
          </div>
          <div className="moneyactions">
            <button className="chipbtn" onClick={() => open({ kind: 'bill' })}><Icon name="plus" />{t('BillIncome')}</button>
            <button className="chipbtn" onClick={() => downloadFile(`nirmaan-payroll-${TODAY}.csv`, exportPayrollCsv(state))}>{say('Payroll CSV', 'मजुरी CSV', 'मज़दूरी CSV')}</button>
            <button className="chipbtn" onClick={() => window.print()}>{t('Print')}</button>
          </div>
        </div>

        <CashAlert />

        {tab === 'cashflow' && (
          <section className="block moneyblock">
            <h2>{t('CashAfterEach')}</h2>
            <CashSteps />
          </section>
        )}

        {tab === 'sites' && (
          <section className="block moneyblock">
            <h2>{t('ClientMoney')}</h2>
            {!ops.sites(state).length && <p className="soft emptyline">{say('Add a site to compare its money here.', 'तुलना पाहण्यासाठी साईट जोडा.', 'तुलना देखने के लिए साइट जोड़ें।')}</p>}
            <ul className="fundcards">
              {ops.sites(state).map((s) => {
                const p = ops.project(state, s.id)
                const over = p.overBudget > 0
                return (
                  <li key={s.id}>
                    <button className="fundcard" onClick={() => open({ kind: 'place', place: s.id })}>
                      <span className="fundhead">
                        <strong>{s.name}</strong>
                        <span className={p.ownMoney ? 'bad' : 'ok'}>
                          {p.ownMoney ? `${ops.crore(p.ownMoney)} ${say("our cash", 'आपले पैसे', 'अपना पैसा')}` : `${ops.crore(p.received - p.spent)} ${say("in hand", 'हातात', 'हाथ में')}`}
                        </span>
                      </span>
                      <span className="lane2">
                        <i className="got" style={{ width: `${Math.min(100, (p.received / s.budget) * 100)}%` }} />
                        <i className={`out ${p.ownMoney ? 'too' : ''}`} style={{ width: `${Math.min(100, p.spentPct)}%` }} />
                      </span>
                      <span className="fundmeta">
                        <small>{say('Received', 'मिळाले', 'मिले')} {ops.crore(p.received)}, {say('spent', 'खर्च', 'खर्च')} {ops.crore(p.spent)}, {say('budget', 'बजेट', 'बजट')} {ops.crore(s.budget)}</small>
                        <small>
                          {ops.rupees(p.today)} {say('today', 'आज', 'आज')}{p.committed > 0 ? `, ${ops.rupees(p.committed)} ${say("upcoming bills", 'येणारी बिले', 'आने वाले बिल')}` : ''}
                          {', '}
                          <em className={over ? 'bad' : p.projectedCost !== null ? 'ok' : 'soft'}>
                            {p.projectedCost === null
                              ? say('forecast at 10% built', '10% नंतर अंदाज', '10% पर अनुमान')
                              : over
                                ? say(`EAC ${ops.crore(p.projectedCost)} (${ops.crore(p.overBudget)} over, CPI ${p.cpi!.toFixed(2)})`, `अंदाजे ${ops.crore(p.projectedCost)} (${ops.crore(p.overBudget)} जास्त)`, `अनुमान ${ops.crore(p.projectedCost)} (${ops.crore(p.overBudget)} ज़्यादा)`)
                                : say(`EAC ${ops.crore(p.projectedCost)} (on budget, CPI ${p.cpi!.toFixed(2)})`, `अंदाजे ${ops.crore(p.projectedCost)} (बजेटमध्ये)`, `अनुमान ${ops.crore(p.projectedCost)} (बजट में)`)}
                          </em>
                        </small>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {tab === 'history' && <History />}

        {tab === 'wages' && (
          <>
            <section className="block moneyblock">
              <h2>{t(toPayday() ? 'WagesEarned' : 'WagesToday')} <b>{ops.rupees(ops.weeklyWages(state))}</b></h2>
              <ul className="wagebars">
                {wages.map(({ p, due, count }) => (
                  <li key={p}>
                    <button onClick={() => open({ kind: 'place', place: p })}>
                      <span>{p === 'camp' ? say("Camp", 'कॅम्प', 'कैंप') : ops.site(state, p).name}<small>{count}</small></span>
                      <i><u style={{ width: `${(due / most) * 100}%` }} /></i>
                      <b>{ops.rupees(due)}</b>
                    </button>
                  </li>
                ))}
              </ul>
              <button className="textbtn lone" onClick={() => open({ kind: 'rates' })}>{say('Day rates', 'रोजचा दर', 'रोज़ की दर')}, {ops.rupees(Math.min(...rates))} {say('to', 'ते', 'से')} {ops.rupees(Math.max(...rates))}</button>
            </section>
            <section className="block">
              <h2>{t('ExpensesToday')} <b>{ops.rupees(expenses.reduce((n, e) => n + e.amount, 0))}</b></h2>
              {expenses.length > 0 ? (
                <div className="ledger">{expenses.map((e, i) => <p className="line" key={i}><span>{e.kind}, {ops.site(state, e.site).name}</span><b>{ops.rupees(e.amount)}</b></p>)}</div>
              ) : (
                <p className="soft emptyline">{say('No site expenses logged today.', 'आज साईट खर्चाची नोंद नाही.', 'आज कोई साइट खर्च दर्ज नहीं।')}</p>
              )}
            </section>
          </>
        )}

        <details className="how">
          <summary>{say('How these numbers are worked out', 'हे आकडे कसे काढले', 'ये आंकड़े कैसे निकले')}</summary>
          <p>Wages are paid on Saturday: days worked this week times the day rate you set for the trade. Half day counts as 0.5 day, absent as 0, and overtime hours pay 1.5× the hourly rate (day rate ÷ 8).</p>
          <p>Next week's wages assume everyone works all {RULES.workWeek} days. The forecast runs to the Saturday after this one, or to the last payment on the list, and counts every payday on the way. Money due the same day goes out before it comes in.</p>
          <p>A project's spending is what was recorded up to last night, plus today's pay for the people working there and any other cost added today. Future bills assigned to a site count in total spent and appear separately as upcoming bills. People at the camp are paid by the company, not a project.</p>
          <p>Moving a worker costs {ops.rupees(ops.costsOf(state).travelShort)} for up to 30 minutes of travel, {ops.rupees(ops.costsOf(state).travelLong)} up to two and a half hours, and about ₹0.90 a minute on longer journeys, rounded to ₹50. A worker covering a better-paid trade gets that trade's rate for the day.</p>
          <p>Sending stock costs one tempo trip, {ops.rupees(ops.costsOf(state).tempoTrip)}. Expenses, moves and trips are added to the site that receives them.</p>
          <p>Projected final cost uses standard Earned Value Management (PMI/PMBOK): Earned Value EV = budget × (% built ÷ 100), Cost Performance Index CPI = EV ÷ spent, and Estimate at Completion EAC = budget ÷ CPI = spent ÷ (% built ÷ 100). Hidden until a site reaches 10% built so early mobilization deposits don't skew the forecast.</p>
        </details>
      </div>
    </>
  )
}
