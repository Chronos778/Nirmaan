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

export function Sites() {
  const { state, open, role, money } = useApp()
  const sites = useSites()
  const late = sites.filter((s) => ops.project(state, s.id).behind > 3)
  return (
    <>
      <div className="band">
        {sites.length > 0 && <p className="figure"><b>{sites.length - late.length}</b><span>of {sites.length} {sites.length === 1 ? 'site' : 'sites'}<br />on schedule</span></p>}
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />Site</button>}
      </div>
      <div className="paper">
        {!sites.length && <NoSites />}
        <ul className="projects">
          {sites.map((s) => {
            const p = ops.project(state, s.id)
            return (
              <li key={s.id}>
                <button onClick={() => open({ kind: 'place', place: s.id })}>
                  <span className="pic"><SitePicture site={s.id} /></span>
                  <span className="facts">
                    <Plate site={s.id} />
                    <strong>{s.project}</strong>
                    <Bars done={p.done} spent={p.spentPct} />
                    <span className={p.behind > 3 ? 'bad' : ''}>
                      {p.behind > 0 ? `${p.behind}% behind plan` : p.behind < 0 ? `${-p.behind}% ahead of plan` : 'On plan'}
                    </span>
                  </span>
                </button>
                {money && p.overBudget > s.budget * 0.02 && <p className="warnline">At this rate it finishes {ops.crore(p.overBudget)} over budget.</p>}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
