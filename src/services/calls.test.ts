import { expect, test } from 'vitest'
import { callList, gaps } from './calls'
import { load, TODAY } from '../domain/data'
import { addDays, weekday } from '../domain/dates'
import * as ops from '../domain/ops'
import { SAMPLE } from '../domain/sample'

const list = (state: ops.State = [], lang: 'en' | 'hi' | 'mr' = 'en') => callList(state, lang, 8, 'Test Builders')

test('calls everyone with a site, once, and nobody at the camp', () => {
  const calls = list(), sent = SAMPLE.workers.filter((w) => w.place !== 'camp')
  expect(calls.map((c) => c.worker.id).sort()).toEqual(sent.map((w) => w.id).sort())
})

test('someone moved today is told the new site, and a call made before that no longer counts', () => {
  const [first] = list(), to = ops.sites([]).find((s) => s.id !== first.site.id)!
  const after = list(ops.withMoves([], to.id, first.worker.trade, [first.worker.id])).find((c) => c.worker.id === first.worker.id)!
  expect(after.site.id).toBe(to.id)
  expect(after.text).toContain(to.name)
  expect(after.told).not.toBe(first.told)
})

test('a site still stopped the next day tells people to stay away, one that starts again does not', () => {
  const { id } = list()[0].site, stop = (days: number): ops.State => [{ label: '', moves: [], transfers: [], stop: { site: id, why: 'Rain', days } }]
  expect(list(stop(2)).find((c) => c.site.id === id)!.text).toMatch(/no work.*do not come/i)
  expect(list(stop(1)).find((c) => c.site.id === id)!.text).toMatch(/Please come to work/)
})

test('on a Saturday the call names Monday, on other days it says tomorrow', () => {
  try {
    const saturday = addDays(TODAY, 5 - weekday(TODAY))
    load({ ...SAMPLE, today: saturday })
    expect(list()[0].text).toContain('on Monday')
    expect(list([], 'hi')[0].text).toContain('सोमवार को')
    load({ ...SAMPLE, today: addDays(saturday, -1) })
    expect(list()[0].text).toContain('tomorrow')
  } finally { load(SAMPLE) }
})

test('a no leaves a gap only up to what the site needs, and nobody free is offered twice', () => {
  expect(gaps([], new Set())).toEqual([])
  const found = gaps([], new Set(list().map((c) => c.worker.id)))
  for (const g of found) expect(g.short).toBeLessThanOrEqual(g.site.need[g.trade])
  const offered = found.flatMap((g) => g.free.map((w) => w.id))
  expect(offered.length).toBeGreaterThan(0)
  expect(new Set(offered).size).toBe(offered.length)
})
