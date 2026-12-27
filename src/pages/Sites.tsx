import { lazy, Suspense, useState } from 'react'
import { TRADES } from '../domain/data'
import { useT } from '../services/i18n'
import * as ops from '../domain/ops'
import { Icon } from '../components/Icon'
import { Bars, Plate, useApp, useSites } from '../app/shared'
import { SitePicture } from '../components/SitePhotos'
import { say } from '../services/words'

const SitesMap = lazy(() => import('../maps/SitesMap').catch(() => ({ default: () => <></> })))

/** Shown wherever sites would be, until there is one. */
export function NoSites() {
  const { open, role } = useApp()
  return (
    <div className="firststep">
      <img src="/sites/plot.jpg" alt="" />
      <strong>{say('No sites yet', 'अजून साईट नाही', 'अभी कोई साइट नहीं')}</strong>
      {role === 'supervisor' ? <p>{say("Your site isn't on the list any more. Ask the office to give you another.", 'तुमची साईट आता यादीत नाही. ऑफिसकडून दुसरी मागा.', 'आपकी साइट अब सूची में नहीं है। ऑफिस से दूसरी मांगें।')}</p>
        : <><p>{say('Add your first site with its budget, people and handover date. Everything else starts from there.', 'पहिली साईट जोडा: बजेट, माणसे आणि ताब्याची तारीख. बाकी सर्व तिथून सुरू होते.', 'पहली साइट जोड़ें: बजट, लोग और सौंपने की तारीख। बाकी सब वहीं से शुरू होता है।')}</p><button className="btn go" onClick={() => open({ kind: 'start' })}>{say('Add a site', 'साईट जोडा', 'साइट जोड़ें')}</button></>}
    </div>
  )
}
/** How the work stands against the plan. */
export const pace = (behind: number) =>
  behind > 0 ? say(`${behind}% behind plan`, `योजनेपेक्षा ${behind}% मागे`, `योजना से ${behind}% पीछे`)
    : behind < 0 ? say(`${-behind}% ahead of plan`, `योजनेपेक्षा ${-behind}% पुढे`, `योजना से ${-behind}% आगे`) : say('On plan', 'योजनेप्रमाणे', 'योजना के अनुसार')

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
  const pins = allSites.flatMap((s) => { const spot = ops.spotOf(state, s.id); return spot ? [{ id: s.id, name: s.name, spot }] : [] })
  const unpinned = allSites.filter((s) => !ops.spotOf(state, s.id))
  const shown = allSites.filter((s) => filter === 'all' || (filter === 'behind' ? isBehind : filter === 'stopped' ? isStopped : isOnTrack)(s.id))

  if (!allSites.length) return <div className="paper"><NoSites /></div>

  return (
    <>
      <div className="band">
        <p className="figure"><b>{allSites.length - lateCount}</b><span>{say(`of ${allSites.length} ${allSites.length === 1 ? 'site' : 'sites'}`, `${allSites.length} पैकी साईट`, `${allSites.length} में से साइट`)}<br />{say('on schedule', 'वेळेवर', 'समय पर')}</span></p>
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />{say('Site', 'साईट', 'साइट')}</button>}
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
        {!shown.length && <p className="empty">{say('No sites match this filter.', 'या फिल्टरमध्ये साईट नाही.', 'इस फ़िल्टर में कोई साइट नहीं।')}</p>}
        <div className="sitesmapwrap">
          {pins.length > 0 && <Suspense fallback={<div className="sitesmap" />}><SitesMap pins={pins} open={(id) => open({ kind: 'place', place: id })} /></Suspense>}
          {role !== 'supervisor' && unpinned.map((s) => <button key={s.id} className="textbtn" onClick={() => open({ kind: 'spot', site: s.id })}>{say(`${s.name} isn't on the map yet. Set its pin`, `${s.name} नकाशावर नाही. पिन लावा`, `${s.name} नक्शे पर नहीं है. पिन लगाएँ`)}</button>)}
        </div>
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
                    <Bars done={p.done} spent={p.spentPct} amount={p.spent} />
                    <span className="sitechips">
                      <em className={crewShort ? 'bad' : ''}>{crewNeed ? `${crewIn}/${crewNeed}` : crewIn} {say('crew', 'कामगार', 'मज़दूर')}</em>
                      <em className={(f.late ?? 0) > 0 ? 'bad' : 'ok'}>
                        {s.handedOver ? (f.late! < 0 ? say(`Handed over ${-f.late!} days early`, `${-f.late!} दिवस लवकर ताबा`, `${-f.late!} दिन पहले सौंपा`) : say('Handed over', 'ताबा दिला', 'सौंप दिया')) : f.finished ? t('Done') : !f.likely ? say("Not started", 'सुरू नाही', 'शुरू नहीं') : f.late! > 0 ? say(`${f.late} days late`, `${f.late} दिवस उशीर`, `${f.late} दिन देरी`) : t('OnTrack')}
                      </em>
                      {money && over && <em className="bad">{ops.crore(p.overBudget)} {say('over', 'जास्त', 'ज़्यादा')}</em>}
                    </span>
                  </span>
                </button>
                <div className="siteitem-foot">
                  <span className={p.behind > 3 ? 'bad' : 'soft'}>
                    {pace(p.behind)}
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
