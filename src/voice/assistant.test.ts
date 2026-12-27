import { describe, expect, it } from 'vitest'
import { known, plan, spoken, type Where } from './assistant'
import { WORKERS } from '../domain/data'
import * as ops from '../domain/ops'
import { settle } from '../domain/settle'

const office: Where = { state: [], sites: ops.sites([]), money: true, office: true }
const supervisor: Where = { ...office, sites: office.sites.filter((s) => s.id === 'saphale'), money: false, office: false }
const nilesh = WORKERS.find((w) => w.name === 'Nilesh Gawde')!
const person = (id: number, said = 'x') => [{ said, ids: [id] }]
/** Every change offered has to be one the server and other screens will accept. */
const made = (said: object, where = office) => {
  const got = plan(said, where)
  if (got.kind !== 'change') throw new Error(JSON.stringify(got))
  expect(settle(got.next.map((a, i) => ({ ...a, id: String(i), by: 'me', at: i }))).filter((a) => a.lost)).toEqual([])
  return got.next
}
const why = (said: object, where = office) => { const got = plan(said, where); return got.kind === 'sorry' ? got.why : got.kind }

describe('plan', () => {
  it('offers changes that the app accepts', () => {
    expect(made({ do: 'material_arrived', site: 'boisar', item: 'cement', qty: 40 }).at(-1)!.bought).toMatchObject({ site: 'boisar', qty: 40 })
    expect(made({ do: 'need_people', site: 'boisar', trade: 'helper', qty: 2 }).at(-1)!.need).toMatchObject({ more: 2 })
    expect(made({ do: 'progress', site: 'virar', qty: 55 }).at(-1)!.progress).toEqual({ site: 'virar', done: 55 })
    expect(made({ do: 'add_worker', name: 'Asha Patil', trade: 'helper', site: 'virar' }).at(-1)!.hired![0]).toMatchObject({ name: 'Asha Patil', place: 'virar' })
    expect(made({ do: 'add_bill', name: 'Crane repair', amount: 8000, direction: 'pay', days: 3 }).at(-1)!.bill).toMatchObject({ amount: -8000, inDays: 3 })
    expect(made({ do: 'remove_worker', people: person(nilesh.id) }).at(-1)!.removed).toEqual({ workerId: nilesh.id })
  })
  it('stops every site, and starts them again', () => {
    const stopped = made({ do: 'stop_work', site: 'all', kind: 'Rain' })
    expect(stopped.length).toBe(office.sites.length)
    expect(made({ do: 'restart_work', site: 'all' }, { ...office, state: stopped }).length).toBe(stopped.length * 2)
  })
  it('asks instead of guessing', () => {
    expect(why({ do: 'add_worker', name: 'Asha' })).toMatch(/trade/)
    expect(why({ do: 'progress', qty: 55 })).toMatch(/site/i)
    expect(why({ do: 'remove_worker', people: [{ said: 'Ramesh', ids: [1, 2] }] })).toMatch(/More than one/)
    expect(why({ do: 'material_used', site: 'virar', item: 'cement', qty: 999999 })).toMatch(/only has/)
    expect(why({ do: 'add_expense', site: 'virar' })).toMatch(/money/i)
    expect(why({ do: 'launch_rocket' })).toMatch(/did not understand/)
    expect(why(null as never)).toMatch(/did not understand/)
  })
  it('keeps a supervisor to their own site and away from money', () => {
    expect(why({ do: 'add_bill', name: 'Sand', amount: 500, direction: 'pay' }, supervisor)).toMatch(/office/)
    expect(why({ do: 'question', topic: 'money' }, supervisor)).toMatch(/office/)
    expect(why({ do: 'announce', message: 'No work today' }, supervisor)).toMatch(/office/i)
    expect(known(supervisor).payments).toEqual([])
    // Naming someone else's site is refused, never quietly moved to their own.
    expect(why({ do: 'progress', site: 'virar', qty: 80 }, supervisor)).toMatch(/site/)
    expect(made({ do: 'progress', qty: 80 }, supervisor).at(-1)!.progress!.site).toBe('saphale')
  })
  it('prepares an announcement without sending it', () => {
    const got = plan({ do: 'announce', heard: 'holiday, heavy rain', message: 'Today is a holiday.', lang: 'en', stopWork: true }, office)
    if (got.kind !== 'call') throw new Error(got.kind)
    expect(got.people.length).toBe(ops.everyone([]).filter((w) => !ops.isLeaving([], w)).length)
    expect(got.stop!.at(-1)!.stop).toMatchObject({ why: 'Rain', days: 1 })
    expect(spoken('en', 'Nirmaan Demo', got.message)).toContain('Today is a holiday. Press 1')
  })
  it('answers from the records and opens screens', () => {
    expect(plan({ do: 'question', topic: 'attendance', site: 'virar' }, office)).toMatchObject({ kind: 'answer' })
    expect(plan({ do: 'question', topic: 'money' }, office)).toMatchObject({ kind: 'answer', sheet: { kind: 'cash' } })
    expect(plan({ do: 'open_screen', screen: 'account' }, office)).toMatchObject({ kind: 'sheet', sheet: { kind: 'account' } })
    expect(plan({ do: 'add_site', name: 'Vasai', amount: 8_000_000 }, office)).toMatchObject({ sheet: { kind: 'start', draft: { name: 'Vasai', budget: 8_000_000 } } })
  })
})
