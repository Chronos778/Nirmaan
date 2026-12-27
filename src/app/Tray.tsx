import { TRADE_NAME, type SiteId, type Worker } from '../domain/data'
import * as ops from '../domain/ops'
import { Hat } from '../components/Hat'
import { dayLabel, phrase, say } from '../services/words'

interface Props {
  state: ops.Entry[]; worker: Worker | null
  send: (to: SiteId) => void; hover: (s: SiteId | null) => void; close: () => void; undo: (id: string) => void; money: () => void
}

/** Always at the bottom: the person you picked up, or the cash that is left. */
export function Tray({ state, worker, send, hover, close, undo, money }: Props) {
  if (worker) {
    const at = ops.whereIs(state, worker), past = ops.record(worker)
    return (
      <div className="tray" role="dialog" aria-label={`Send ${worker.name}`}>
        <div className="who">
          <Hat trade={worker.trade} />
          <div>
            <strong>{worker.name}</strong>
            <span>{TRADE_NAME[worker.trade][0]}{worker.also && `, also ${TRADE_NAME[worker.also][0]}`}</span>
            {past && <span className="came">{past.pct}% past attendance{worker.samplePast && ' (sample)'}</span>}
          </div>
        </div>
        <div className="sendto">
          {ops.sites(state).map((s) => s.id).filter((s) => s !== at).map((s) => {
            const p = ops.tryMove(state, worker.id, s)
            return (
              <button key={s} className={p.fills && !p.leavesShort && !p.late ? 'best' : ''} onClick={() => send(s)}
                onMouseEnter={() => hover(s)} onMouseLeave={() => hover(null)} onFocus={() => hover(s)} onBlur={() => hover(null)}>
                <strong>{ops.site(state, s).name}</strong>
                <span>{ops.clock(p.move.arrives)}, {ops.rupees(p.move.cost)}</span>
                <span>{p.late ? say("Too late", 'उशीर होईल', 'देर होगी') : p.leavesShort ? `${ops.placeName(state, at)} goes short` : p.fills ? say("Needed there", 'तिथे हवे', 'वहां चाहिए') : say("Not needed", 'गरज नाही', 'ज़रूरत नहीं')}</span>
              </button>
            )
          })}
        </div>
        <button className="close" onClick={close}>{say('Cancel', 'रद्द करा', 'रद्द करें')}</button>
      </div>
    )
  }

  const { rows: every, lowest, first } = ops.cashbook(state), bank = ops.bankOf(state)
  // Days when nothing is paid look the same as today, so they are left out.
  const rows = every.filter((r) => r.amount !== 0)
  const last = state.at(-1)
  const extra = last ? ops.actionCost(last) : 0
  // There is room for about eight. Today's own costs share a step, and the day cash runs out and the lowest point always show.
  const own = rows.filter((r) => r.inDays === 0 && ['wages', 'moves', 'spent'].includes(r.id)), rest = rows.filter((r) => !own.includes(r))
  if (!last && !rows.length) return null
  const steps = [
    { id: 'bank', inDays: 0, day: 'Today', what: 'In the bank', balance: bank },
    ...(own.length ? [{ ...own.at(-1)!, what: own.length > 1 ? 'Wages and costs' : own[0].what }] : []),
    ...rest.filter((r, i) => i < 5 || r === lowest || r === first),
  ]
  const top = Math.max(1, ...steps.map((r) => r.balance))
  return (
    <div className="tray cash">
      {last && (
        <div className="last" role="status">
          <strong>{last.label}</strong>
          <span>{last.lost ?? `${last.by}${extra ? `, ${ops.rupees(extra)} extra` : ''}`}</span>
          <button onClick={() => undo(last.id)}>{say('Undo', 'मागे घ्या', 'वापस लें')}</button>
        </div>
      )}
      <ol onClick={money}>
        {steps.map((r) => (
          <li key={r.id} className={r.balance < 0 ? 'low' : ''}>
            <i style={{ height: `${Math.max(4, (r.balance / top) * 100)}%` }} />
            <div>
              <span>{r.id === 'bank' ? phrase(r.what) : <>{dayLabel(r.inDays)} · {phrase(r.what)}</>}</span>
              <strong>{ops.rupees(r.balance)}</strong>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
