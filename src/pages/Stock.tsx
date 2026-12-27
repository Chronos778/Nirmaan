import { useState } from 'react'
import { ITEM_NAME, type Item, type SiteId } from '../domain/data'
import { useT, type TextKey } from '../services/i18n'
import * as ops from '../domain/ops'
import { useApp, useSites } from '../app/shared'
import { NoSites } from './Sites'
import { amountOf, dayWord, itemWord, say, workdayShort } from '../services/words'

type StockTab = 'all' | Item
/** Working days on the chart, today first. */
const SPAN = 7
const pct = (days: number) => `${(Math.min(SPAN, days) / SPAN) * 100}%`
const daysLeft = (n: number) => {
  const d = Math.round(n * 10) / 10
  return say(`${d} ${d === 1 ? 'day' : 'days'} left`, `${d} दिवस पुरेल`, `${d} दिन चलेगा`)
}

export function Stock() {
  const { state, open, role } = useApp()
  const t = useT()
  const matLabel = (m: Item) => { const key = ({ cement: 'Cement', steel: 'Steel', blocks: 'Blocks' } as Record<string, TextKey>)[m]; return key ? t(key) : ITEM_NAME[m] }
  const custom = (m: StockTab) => ops.materials(state).some((x) => x.id === m)
  const [chosen, setItem] = useState<StockTab>('all')
  // A material that has just been removed has no tab any more.
  const item = chosen === 'all' || ops.items(state).includes(chosen) ? chosen : 'all'
  const isSup = role === 'supervisor'
  const visibleSites = useSites()
  const days = Array.from({ length: SPAN }, (_, n) => workdayShort(n))
  const low = visibleSites.flatMap((s) => ops.siteDecisions(state, s.id)).filter((d) => d.kind === 'stock')

  const entries = item === 'all'
    ? visibleSites
      .flatMap((s) => ops.items(state).map((mat) => ({ s, mat, k: ops.stockAt(state, s.id, mat) })))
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

  if (!visibleSites.length) return <div className="paper"><NoSites /></div>

  return (
    <>
      <div className="band stack">
        <p className="figure words">
          {worst.length ? (
            <><b>{worst.length} {say(worst.length === 1 ? 'shortage' : 'shortages', 'ठिकाणी कमतरता', 'जगह कमी')}</b><span>{[...new Set(worst.map((d) => ops.site(state, d.site).name))].join(', ')}, {say('before the next truck', 'पुढची गाडी येण्याआधी', 'अगली गाड़ी से पहले')}</span></>
          ) : !entries.length ? (
            <><b>{say(`No ${item === 'all' ? 'stock' : ITEM_NAME[item].toLowerCase()} yet`, 'अजून साठा नाही', 'अभी स्टॉक नहीं')}</b><span>{say('on any site', 'कोणत्याही साईटवर', 'किसी भी साइट पर')}</span></>
          ) : (
            <><b>{say(`Enough ${item === 'all' ? 'stock' : ITEM_NAME[item].toLowerCase()}`, 'साठा पुरेसा आहे', 'स्टॉक काफ़ी है')}</b><span>{say('at every site until the next truck', 'पुढची गाडी येईपर्यंत सर्व साईटवर', 'अगली गाड़ी तक हर साइट पर')}</span></>
          )}
        </p>
        <div className="segment stockseg" role="group" aria-label="Material">
          <button aria-pressed={item === 'all'} onClick={() => setItem('all')}>{t('All')}{low.length > 0 && <i className="dot" aria-label="low" />}</button>
          {ops.items(state).map((i) => <button key={i} aria-pressed={i === item} onClick={() => setItem(i)}>{matLabel(i)}{low.some((d) => d.item === i) && <i className="dot" aria-label="low" />}</button>)}
        </div>
      </div>
      <div className="paper">
        {entries.length > 0 && <div className="days" aria-hidden="true">{days.map((d) => <span key={d}>{d}</span>)}</div>}
        <ul className="runway">
          {entries.map(({ s, mat, k }) => (
            <li key={`${s.id}-${mat}`} className="runwayitem">
              <div className="runwayrow">
                <button className="runwaybtn" onClick={() => open({ kind: 'stock', site: s.id, item: mat })}>
                  <span className="head">
                    <strong>{s.name}{item === 'all' && <small className="matlabel">{itemWord(mat)}</small>}</strong>
                    <span>{amountOf(k.have, mat)}<small className="daysleft">{daysLeft(k.lasts)}</small></span>
                  </span>
                  <span className="lane">
                    <i className={`has ${k.short ? 'cut' : ''}`} style={{ width: pct(k.lasts) }} />
                    {k.short > 0 && <i className="hole" style={{ left: pct(k.lasts), width: `calc(${pct(k.days)} - ${pct(k.lasts)})` }} />}
                    {k.days < SPAN && <Truck left={pct(k.days)} />}
                  </span>
                  {k.short > 0 && <span className="bad">{say(`${ops.qty(k.short, mat)} short before ${k.truck}`, `${dayWord(k.truck)}च्या आधी ${amountOf(k.short, mat)} कमी`, `${dayWord(k.truck)} से पहले ${amountOf(k.short, mat)} कम`)}</span>}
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
            <h2>{say('Sent between sites today', 'आज साईटमध्ये पाठवलेले', 'आज साइटों के बीच भेजा')}</h2>
            {sent.map((t, i) => <p key={i} className="line"><span>{ops.site(state, t.from).name} → {ops.site(state, t.to).name} ({itemWord(t.item)})</span><b>{amountOf(t.qty, t.item)}</b></p>)}
          </section>
        )}
        {!entries.length && <p className="empty">{say(`Record ${item === 'all' ? 'material' : ITEM_NAME[item].toLowerCase()} when it arrives, and you'll be warned before it runs out.`, 'साहित्य आले की नोंदवा. संपण्याआधी इथे सूचना मिळेल.', 'सामान आए तो दर्ज करें. ख़त्म होने से पहले यहाँ चेतावनी मिलेगी.')}</p>}
        <div className="moneyactions stockactions">
          <button className="chipbtn" onClick={() => open({ kind: 'buy', item: item === 'all' ? undefined : item })}>{t('MaterialArrived')}</button>
          {entries.length > 0 && <button className="chipbtn" onClick={() => open({ kind: 'late' })}>{t('ChangeDelivery')}</button>}
          <button className="chipbtn" onClick={() => open({ kind: 'material' })}>{say('Add a material', 'साहित्य जोडा', 'सामान जोड़ें')}</button>
          {!isSup && custom(item) && <button className="chipbtn" onClick={() => { open({ kind: 'material', id: item }) }}>{say('Edit this material', 'हे साहित्य बदला', 'यह सामान बदलें')}</button>}
          <button className="chipbtn" onClick={() => open({ kind: 'contacts', tab: 'supplier' })}>{say('Suppliers', 'पुरवठादार', 'सप्लायर')}</button>
        </div>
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
