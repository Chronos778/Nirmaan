import { CASH, SITES, TRADE_NAME, type SiteId, type Worker } from './data'
import * as ops from './ops'
import { Hat } from './Hat'

interface Props {
  state: ops.State; worker: Worker | null
  send: (to: SiteId) => void; hover: (s: SiteId | null) => void; close: () => void; undo: () => void; money: () => void
}

/** Always at the bottom: the person you picked up, or the cash that is left. */
export function Tray({ state, worker, send, hover, close, undo, money }: Props) {
  if (worker) {
    return (
      <div className="tray" role="dialog" aria-label={`Send ${worker.name}`}>
        <div className="who">
          <Hat trade={worker.trade} />
          <div>
            <strong>{worker.name}</strong>
            <span>{TRADE_NAME[worker.trade][0]}{worker.also && `, also ${TRADE_NAME[worker.also][0]}`}</span>
          </div>
        </div>
        <div className="sendto">
          {SITES.map((s) => s.id).filter((s) => s !== worker.place).map((s) => {
            const p = ops.tryMove(state, worker.id, s)
            return (
              <button key={s} className={p.fills && !p.leavesShort && !p.late ? 'best' : ''} onClick={() => send(s)}
                onMouseEnter={() => hover(s)} onMouseLeave={() => hover(null)} onFocus={() => hover(s)} onBlur={() => hover(null)}>
                <strong>{ops.site(s).name}</strong>
                <span>{ops.clock(p.move.arrives)}, {ops.rupees(p.move.cost)}</span>
                <span>{p.late ? 'Too late' : p.leavesShort ? `${ops.placeName(worker.place)} goes short` : p.fills ? 'Needed there' : 'Not needed'}</span>
              </button>
            )
          })}
        </div>
        <button className="close" onClick={close}>Cancel</button>
      </div>
    )
  }

  const { rows, lowest } = ops.cashbook(state)
  const last = state.at(-1)
  const steps = [{ day: 'Today', what: 'In the bank', amount: 0, balance: CASH.bank }, ...rows]
  return (
    <div className="tray cash">
      {last && (
        <div className="last" role="status">
          <strong>{last.label}</strong>
          <span>{ops.rupees(ops.actionCost(last))} extra</span>
          <button onClick={undo}>Undo</button>
        </div>
      )}
      <ol onClick={money}>
        {steps.map((r) => (
          <li key={r.day + r.what} className={r === lowest ? 'low' : ''}>
            <i style={{ height: `${Math.max(4, (r.balance / CASH.bank) * 100)}%` }} />
            <div>
              <span>{r.day}, {r.what}</span>
              <strong>{ops.rupees(r.balance)}</strong>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
