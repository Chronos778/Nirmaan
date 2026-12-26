/** What a spoken roll call means for one site's ticks. The listener is a machine guessing, so anything unsure is left for the person. */
export interface HeardSite { id: string; crew: { id: number; name: string }[] }
export interface Note { kind: 'unknown' | 'which' | 'half'; name: string }
export interface Heard { site: string; words: string; marks: Record<number, boolean>; notes: Note[] }

/**
 * `here` is the site on screen, meant when no site is named. Returns `no_site` if neither says which,
 * and `nothing` if no tick could be worked out.
 */
export function readHeard(raw: unknown, sites: HeardSite[], here?: string): Heard | 'no_site' | 'nothing' {
  const { heard, site, rest, people } = (raw ?? {}) as Record<string, unknown>
  const named = typeof site === 'string' ? site : ''
  const at = sites.find((s) => s.id === (named || here || (sites.length === 1 ? sites[0].id : '')))
  if (!at) return 'no_site'
  const marks: Record<number, boolean> = {}
  if (rest === 'present' || rest === 'absent') for (const w of at.crew) marks[w.id] = rest === 'present'
  const notes: Note[] = []
  for (const p of Array.isArray(people) ? people : []) {
    const { said, ids, status } = (p ?? {}) as Record<string, unknown>
    const name = typeof said === 'string' ? said.trim().slice(0, 60) : ''
    const could = at.crew.filter((w) => Array.isArray(ids) && ids.includes(w.id))
    // Never leave someone ticked in or out by the "everyone else" rule when they were named and are unsure.
    if (could.length !== 1) {
      for (const w of could) delete marks[w.id]
      notes.push({ kind: could.length ? 'which' : 'unknown', name: name || could[0]?.name || '' })
    } else if (status === 'half') {
      delete marks[could[0].id]
      notes.push({ kind: 'half', name: could[0].name })
    } else if (status === 'present' || status === 'absent') marks[could[0].id] = status === 'present'
  }
  if (!Object.keys(marks).length && !notes.length) return 'nothing'
  return { site: at.id, words: typeof heard === 'string' ? heard.trim().slice(0, 300) : '', marks, notes }
}
