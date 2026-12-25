import { useState } from 'react'
import { ITEMS, ITEM_NAME, type Item } from './data'
import * as ops from './ops'
import { useApp } from './shared'

const DAYS = ['Today', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const pct = (days: number) => `${(Math.min(DAYS.length, days) / DAYS.length) * 100}%`

export function Stock() {
  const { state, open, role, roleSite } = useApp()
  const [item, setItem] = useState<Item>('cement')
  const isSup = role === 'supervisor'
  const low = ops.siteDecisions(state, isSup ? roleSite : undefined).filter((d) => d.kind === 'stock')
  const rows = ops.sites(state).filter((s) => !isSup || s.id === roleSite).map((s) => ({ s, k: ops.stockAt(state, s.id, item) })).filter((r) => r.k)
  const sent = state.flatMap((a) => a.transfers).filter((t) => t.item === item)
  const worst = low.filter((d) => d.item === item)
  return (
    <>
      <div className="band stack">
        <p className="figure words">{worst.length ? <><b>{ops.listOf(worst.map((d) => ops.site(state, d.site).name))}</b><span>will run out of {item} before the truck</span></> : <><b>Enough {item}</b><span>at every site until the next truck</span></>}</p>
        <div className="segment" role="group" aria-label="Material">
          {ITEMS.map((i) => <button key={i} aria-pressed={i === item} onClick={() => setItem(i)}>{ITEM_NAME[i]}{low.some((d) => d.item === i) && <i className="dot" aria-label="low" />}</button>)}
        </div>
      </div>
      <div className="paper">
        <div className="days" aria-hidden="true">{DAYS.map((d) => <span key={d}>{d}</span>)}</div>
        <ul className="runway">
          {rows.map(({ s, k }) => (
            <li key={s.id}>
              <button onClick={() => open({ kind: 'stock', site: s.id, item })}>
                <span className="head"><strong>{s.name}</strong><span>{ops.qty(k!.have, item)}</span></span>
                <span className="lane">
                  <i className={`has ${k!.short ? 'cut' : ''}`} style={{ width: pct(k!.lasts) }} />
                  {k!.short > 0 && <i className="hole" style={{ left: pct(k!.lasts), width: `calc(${pct(k!.days)} - ${pct(k!.lasts)})` }} />}
                  {k!.days < DAYS.length && <Truck left={pct(k!.days)} />}
                </span>
                {k!.short > 0 && <span className="bad">{ops.qty(k!.short, item)} short before {k!.truck}</span>}
              </button>
            </li>
          ))}
        </ul>
        {sent.length > 0 && (
          <section className="block">
            <h2>Sent between sites today</h2>
            {sent.map((t, i) => <p key={i} className="line"><span>{ops.site(state, t.from).name} to {ops.site(state, t.to).name}</span><b>{ops.qty(t.qty, t.item)}</b></p>)}
          </section>
        )}
        <button className="textbtn lone" onClick={() => open({ kind: 'buy', item })}>Add material that arrived</button>
        <button className="textbtn lone tight" onClick={() => open({ kind: 'late' })}>Change a delivery date</button>
      </div>
    </>
  )
}

const Truck = ({ left }: { left: string }) => (
  <svg className="truck" style={{ left }} viewBox="0 0 36 26" aria-hidden="true">
    <rect x="2" y="4" width="20" height="15" rx="2.500" className="load" /><path d="M22 9h6.500L34 14v5H22Z" className="cab" />
    <circle cx="9" cy="20.500" r="3.500" /><circle cx="27.500" cy="20.500" r="3.500" />
  </svg>
)
