import { useState } from 'react'
import { TRADES } from './data'
import { useT } from './i18n'
import * as ops from './ops'
import { Icon } from './Icon'
import { Bars, Plate, useApp, useSites } from './shared'
import { SitePicture } from './SitePhotos'

/** Shown wherever sites would be, until there is one. */
export function NoSites() {
  const { open, role } = useApp()
  return (
    <div className="firststep">
      <img src="/sites/plot.jpg" alt="" />
      <strong>No sites yet</strong>
      {role === 'supervisor' ? <p>Your site isn't on the list any more. Ask the office to give you another.</p>
        : <><p>Add your first site with its budget, people and handover date. Everything else starts from there.</p><button className="btn go" onClick={() => open({ kind: 'start' })}>Add a site</button></>}
    </div>
  )
}
type SiteFilter = 'all' | 'behind' | 'ontrack' | 'stopped'

export function Sites() {
  const { state, open, role, money } = useApp()
  const t = useT()
  const [filter, setFilter] = useState<SiteFilter>('all')
  const allSites = useSites()
  const isBehind = (id: string) => ops.project(state, id).behind > 3
  const isStopped = (id: string) => !!ops.stopped(state, id)
  const isOnTrack = (id: string) => !isBehind(id) && !isStopped(id)
  const lateCount = allSites.filter((s) => isBehind(s.id)).length
  const stoppedCount = allSites.filter((s) => isStopped(s.id)).length
  const onTrackCount = allSites.filter((s) => isOnTrack(s.id)).length
  const shown = allSites.filter((s) => filter === 'all' || (filter === 'behind' ? isBehind : filter === 'stopped' ? isStopped : isOnTrack)(s.id))

  return (
    <>
      <div className="band">
        {allSites.length > 0 && <p className="figure"><b>{allSites.length - lateCount}</b><span>of {allSites.length} {allSites.length === 1 ? 'site' : 'sites'}<br />on schedule</span></p>}
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />Site</button>}
      </div>
      <div className="paper">
        {allSites.length > 1 && (
          <div className="sitebar sitesfilter" role="group" aria-label="Filter sites">
            <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>{t('All')} <span>{allSites.length}</span></button>
            <button aria-pressed={filter === 'behind'} onClick={() => setFilter('behind')}>{t('Behind')} <span>{lateCount}</span></button>
            <button aria-pressed={filter === 'ontrack'} onClick={() => setFilter('ontrack')}>{t('OnTrack')} <span>{onTrackCount}</span></button>
            {stoppedCount > 0 && <button aria-pressed={filter === 'stopped'} onClick={() => setFilter('stopped')}>{t('Stopped')} <span>{stoppedCount}</span></button>}
          </div>
        )}
        {!allSites.length ? <NoSites /> : !shown.length && <p className="empty">No sites match this filter.</p>}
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
                      {money && over && <em className="bad">{ops.crore(p.overBudget)} over</em>}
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
