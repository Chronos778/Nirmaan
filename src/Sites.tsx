import { useState } from 'react'
import { TRADES } from './data'
import { useT } from './i18n'
import * as ops from './ops'
import { Icon } from './Icon'
import { Bars, Plate, useApp } from './shared'
import { SitePicture } from './SitePhotos'

type SiteFilter = 'all' | 'behind' | 'ontrack' | 'stopped'

export function Sites() {
  const { state, open, role, roleSite } = useApp()
  const t = useT()
  const [filter, setFilter] = useState<SiteFilter>('all')
  const allSites = ops.sites(state).filter((s) => role !== 'supervisor' || s.id === roleSite)
  const isBehind = (id: string) => ops.project(state, id).behind > 3
  const isStopped = (id: string) => !!ops.stopped(state, id)
  const lateCount = allSites.filter((s) => isBehind(s.id)).length
  const stoppedCount = allSites.filter((s) => isStopped(s.id)).length
  const onTrackCount = allSites.length - lateCount - stoppedCount
  const shown = allSites.filter((s) =>
    filter === 'all' ? true
      : filter === 'behind' ? isBehind(s.id)
        : filter === 'stopped' ? isStopped(s.id)
          : !isBehind(s.id) && !isStopped(s.id),
  )

  return (
    <>
      <div className="band">
        <p className="figure"><b>{allSites.length - lateCount}</b><span>of {allSites.length} sites<br />on schedule</span></p>
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />Site</button>}
      </div>
      <div className="paper">
        {allSites.length > 1 && (
          <div className="sitebar sitesfilter" role="group" aria-label="Filter sites">
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('All')} <span>{allSites.length}</span></button>
            <button aria-pressed={filter === 'behind'} onClick={() => setFilter('behind')}>{t('Behind')} <span>{lateCount}</span></button>
            <button aria-pressed={filter === 'ontrack'} onClick={() => setFilter('ontrack')}>{t('OnTrack')} <span>{Math.max(0, onTrackCount)}</span></button>
            {stoppedCount > 0 && <button aria-pressed={filter === 'stopped'} onClick={() => setFilter('stopped')}>{t('Stopped')} <span>{stoppedCount}</span></button>}
          </div>
        )}
        {!shown.length && <p className="empty">No sites match this filter.</p>}
        <ul className="sitecards">
          {shown.map((s) => {
            const p = ops.project(state, s.id)
            const f = ops.finishDate(state, s.id)
            const stop = ops.stopped(state, s.id)
            const crewIn = ops.headcount(state, s.id)
            const crewNeed = TRADES.reduce((n, t) => n + ops.cell(state, s.id, t).need, 0)
            const crewShort = crewNeed > crewIn
            const over = p.overBudget > s.budget * 0.02
            return (
              <li key={s.id} className="siteitem">
                <button className="sitemain" onClick={() => open({ kind: 'place', place: s.id })}>
                  <span className="pic"><SitePicture site={s.id} /></span>
                  <span className="facts">
                    <span className="factstop">
                      <Plate site={s.id} />
                      {stop && <em className="sitechip wait">{t('Stopped')}</em>}
                    </span>
                    <strong>{s.project}</strong>
                    <Bars done={p.done} spent={p.spentPct} />
                    <span className="sitechips">
                      <em className={crewShort ? 'bad' : ''}>{crewIn}/{crewNeed} crew</em>
                      <em className={(f.late ?? 0) > 0 ? 'bad' : 'ok'}>
                        {f.finished ? 'Done' : !f.likely ? 'No pace' : f.late! > 0 ? `${f.late}d late` : 'On time'}
                      </em>
                      {over && <em className="bad">{ops.crore(p.overBudget)} over</em>}
                    </span>
                  </span>
                </button>
                <div className="siteitem-foot">
                  <span className={p.behind > 3 ? 'bad' : 'soft'}>
                    {p.behind > 0 ? `${p.behind}% behind plan` : p.behind < 0 ? `${-p.behind}% ahead of plan` : 'On plan'}
                  </span>
                  <button className="textbtn" onClick={() => open({ kind: 'progress', site: s.id })}>{t('UpdateProgress')}</button>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
