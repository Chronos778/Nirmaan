import { useState } from 'react'
import { ITEMS, ITEM_NAME, type Item, type SiteId } from './data'
import { useT, type TextKey } from './i18n'
import * as ops from './ops'
import { useApp, useSites } from './shared'

type StockTab = 'all' | Item
/** Working days on the chart, today first. */
const SPAN = 7
const pct = (days: number) => `${(Math.min(SPAN, days) / SPAN) * 100}%`
const daysLeft = (n: number) => `${n < 1 ? n.toFixed(1) : Math.round(n * 10) / 10}d left`

export function Stock() {
  const { state, open, role } = useApp()
  const t = useT()
  const matLabel = (m: Item) => t(({ cement: 'Cement', steel: 'Steel', blocks: 'Blocks' } as Record<Item, TextKey>)[m])
  const [item, setItem] = useState<StockTab>('all')
  const isSup = role === 'supervisor'
  const visibleSites = useSites()
  const days = Array.from({ length: SPAN }, (_, n) => (n ? ops.workday(n).slice(0, 3) : 'Today'))
  const low = visibleSites.flatMap((s) => ops.siteDecisions(state, s.id)).filter((d) => d.kind === 'stock')

  const entries = item === 'all'
    ? visibleSites
      .flatMap((s) => ITEMS.map((mat) => ({ s, mat, k: ops.stockAt(state, s.id, mat) })))
      .filter((r): r is { s: typeof visibleSites[number]; mat: Item; k: NonNullable<ReturnType<typeof ops.stockAt>> } => !!r.k)
      .sort((a, b) => Number(b.k.short > 0) - Number(a.k.short > 0) || a.k.lasts - b.k.lasts)
    : visibleSites
      .map((s) => ({ s, mat: item, k: ops.stockAt(state, s.id, item) }))
      .filter((r): r is { s: typeof visibleSites[number]; mat: Item; k: NonNullable<ReturnType<typeof ops.stockAt>> } => !!r.k)

  const worst = item === 'all' ? low : low.filter((d) => d.item === item)
  const sent = state.flatMap((a) => a.transfers).filter((t) => item === 'all' || t.item === item)

  const fixStock = (siteId: SiteId, mat: Item, shortQty: number) => {
    const from = ops.stockSource(state, siteId, mat)
    if (from) {
      open({
        kind: 'preview',
        title: `Send ${ITEM_NAME[mat].toLowerCase()} to ${ops.site(state, siteId).name}`,
        next: ops.withStock(state, from.id, siteId, mat, shortQty),
        cta: `Confirm, send ${ops.qty(shortQty, mat)}`,
      })
    } else {
      open({ kind: 'stock', site: siteId, item: mat })
    }
  }

  return (
    <>
      <div className="band stack">
        <p className="figure words">
          {worst.length ? (
            <><b>{worst.length} {worst.length === 1 ? 'shortage' : 'shortages'}</b><span>{ops.listOf([...new Set(worst.map((d) => ops.site(state, d.site).name))])} before next truck</span></>
          ) : !entries.length ? (
            <><b>No {item === 'all' ? 'stock' : item} yet</b><span>on any site</span></>
          ) : (
            <><b>Enough {item === 'all' ? 'stock' : item}</b><span>at every site until the next truck</span></>
          )}
        </p>
        <div className="segment stockseg" role="group" aria-label="Material">
          <button aria-pressed={item === 'all'} onClick={() => setItem('all')}>{t('All')}{low.length > 0 && <i className="dot" aria-label="low" />}</button>
          {ITEMS.map((i) => <button key={i} aria-pressed={i === item} onClick={() => setItem(i)}>{matLabel(i)}{low.some((d) => d.item === i) && <i className="dot" aria-label="low" />}</button>)}
        </div>
      </div>
      <div className="paper">
        <div className="days" aria-hidden="true">{days.map((d) => <span key={d}>{d}</span>)}</div>
        <ul className="runway">
          {entries.map(({ s, mat, k }) => (
            <li key={`${s.id}-${mat}`} className="runwayitem">
              <div className="runwayrow">
                <button className="runwaybtn" onClick={() => open({ kind: 'stock', site: s.id, item: mat })}>
                  <span className="head">
                    <strong>{s.name}{item === 'all' && <small className="matlabel"> · {ITEM_NAME[mat]}</small>}</strong>
                    <span>{ops.qty(k.have, mat)} <small className="daysleft">({daysLeft(k.lasts)})</small></span>
                  </span>
                  <span className="lane">
                    <i className={`has ${k.short ? 'cut' : ''}`} style={{ width: pct(k.lasts) }} />
                    {k.short > 0 && <i className="hole" style={{ left: pct(k.lasts), width: `calc(${pct(k.days)} - ${pct(k.lasts)})` }} />}
                    {k.days < SPAN && <Truck left={pct(k.days)} />}
                  </span>
                  {k.short > 0 && <span className="bad">{ops.qty(k.short, mat)} short before {k.truck}</span>}
                </button>
                {k.short > 0 && !isSup && (
                  <button className="btn small stockfixbtn" onClick={() => fixStock(s.id, mat, k.short)}>{t('Fix')}</button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {sent.length > 0 && (
          <section className="block">
            <h2>Sent between sites today</h2>
            {sent.map((t, i) => <p key={i} className="line"><span>{ops.site(state, t.from).name} to {ops.site(state, t.to).name} ({ITEM_NAME[t.item]})</span><b>{ops.qty(t.qty, t.item)}</b></p>)}
          </section>
        )}
        {entries.length > 0 ? <div className="moneyactions stockactions">
          <button className="chipbtn" onClick={() => open({ kind: 'buy', item: item === 'all' ? 'cement' : item })}>{t('MaterialArrived')}</button>
          <button className="chipbtn" onClick={() => open({ kind: 'late' })}>{t('ChangeDelivery')}</button>
        </div> : <p className="empty">Say how much {item === 'all' ? 'material' : item} a site uses when you add it, and it's tracked here.</p>}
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
