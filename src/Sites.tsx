import * as ops from './ops'
import { Icon } from './Icon'
import { Bars, Plate, useApp } from './shared'
import { SitePicture } from './SitePhotos'

export function Sites() {
  const { state, open, role, roleSite } = useApp()
  const sites = ops.sites(state).filter((s) => role !== 'supervisor' || s.id === roleSite)
  const late = sites.filter((s) => ops.project(state, s.id).behind > 3)
  return (
    <>
      <div className="band">
        <p className="figure"><b>{sites.length - late.length}</b><span>of {sites.length} sites<br />on schedule</span></p>
        {role !== 'supervisor' && <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />Site</button>}
      </div>
      <div className="paper">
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
                {p.overBudget > s.budget * 0.02 && <p className="warnline">At this rate it finishes {ops.crore(p.overBudget)} over budget.</p>}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
