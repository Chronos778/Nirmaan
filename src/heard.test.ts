import { describe, expect, it } from 'vitest'
import { readHeard } from './heard'

const sites = [
  { id: 'virar', crew: [{ id: 1, name: 'Nilesh Patil' }, { id: 2, name: 'Ramesh Yadav' }, { id: 3, name: 'Ramesh More' }] },
  { id: 'boisar', crew: [{ id: 4, name: 'Sunil Pawar' }] },
]
const except = (ids: number[], status = 'absent') => ({ site: 'virar', rest: 'present', people: [{ said: 'Nilesh', ids, status }] })

describe('readHeard', () => {
  it('marks everyone in except the one named', () => {
    expect(readHeard({ heard: ' all present except Nilesh ', ...except([1]) }, sites)).toEqual({ site: 'virar', words: 'all present except Nilesh', marks: { 1: false, 2: true, 3: true }, notes: [] })
  })
  it('leaves an unsure name for the person', () => {
    expect(readHeard(except([2, 3]), sites)).toMatchObject({ marks: { 1: true }, notes: [{ kind: 'which', name: 'Nilesh' }] })
    expect(readHeard(except([1], 'half'), sites)).toMatchObject({ marks: { 2: true, 3: true }, notes: [{ kind: 'half', name: 'Nilesh Patil' }] })
    expect(readHeard(except([]), sites)).toMatchObject({ notes: [{ kind: 'unknown', name: 'Nilesh' }] })
  })
  it('ignores ids from another site', () => {
    expect(readHeard(except([4]), sites)).toMatchObject({ marks: { 1: true, 2: true, 3: true }, notes: [{ kind: 'unknown' }] })
  })
  it('uses the site on screen when none is named', () => {
    expect(readHeard({ site: '', rest: 'unchanged', people: [{ said: 'Sunil', ids: [4], status: 'absent' }] }, sites, 'boisar')).toMatchObject({ site: 'boisar', marks: { 4: false } })
    expect(readHeard({ site: '', rest: 'present', people: [] }, sites)).toBe('no_site')
    expect(readHeard({ site: 'virar', rest: 'unchanged', people: [] }, sites)).toBe('nothing')
  })
})
