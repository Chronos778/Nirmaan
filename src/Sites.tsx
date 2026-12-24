import * as ops from './ops'
import { Building } from './Building'
import { Icon } from './Icon'
import { Plate, useApp } from './shared'

export function Sites() {
  const { state, open } = useApp()
  const sites = ops.sites(state)
  const late = sites.filter((s) => ops.project(state, s.id).behind > 3)
  return (
    <>
      <div className="band">
        <p className="figure"><b>{sites.length - late.length}</b><span>of {sites.length} sites<br />on schedule</span></p>
        <button className="onsea" onClick={() => open({ kind: 'start' })}><Icon name="plus" />Site</button>
      </div>
      <div className="paper">
        <p className="hint">Solid is built. The line shows how high the spending has reached.</p>
        <ul className="projects">
          {sites.map((s) => {
            const p = ops.project(state, s.id)
            const heavy = p.spentPct - p.done > 5
            return (
              <li key={s.id}>
                <button onClick={() => open({ kind: 'place', place: s.id })}>
                  <Building kind={s.kind} done={p.done} spent={p.spentPct} />
                  <span className="facts">
                    <Plate site={s.id} />
                    <span className="two">
                      <span><b>{p.done}%</b>built</span>
                      <span className={heavy ? 'bad' : ''}><b>{p.spentPct}%</b>spent</span>
                    </span>
                    <span>{s.project}</span>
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
