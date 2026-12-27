import { expect, test } from 'vitest'
import * as ops from '../domain/ops'
import { examples, reply, type Access } from './whatsapp'

const virar: Access = { site: 'virar', lang: 'en' }
const manager = { ...virar, site: '*' }
const now = 100_000

test('status and summaries use the current records without revealing other sites or finances', () => {
  const state = ops.withProgress(ops.withBought([], 'virar', 'cement', 10, 0), 'virar', 55)
  const status = reply(state, virar, ' STATUS   Virar ', 1).text
  expect(status).toContain('Progress 55%')
  expect(status).toContain('Cement (bags) 150')
  expect(reply(state, virar, 'summary', 1).text).toContain(status)
  expect(reply(state, virar, 'summary', 1).text).not.toMatch(/Palghar|₹|wages/i)
  expect(reply(state, manager, 'summary', 1).text).toContain('Saphale')
  expect(reply(state, virar, 'status palghar', 1).text).toContain('unavailable')
  expect(reply(state, virar, 'attendance palghar', 1).text).not.toContain('Shankar')
  expect(reply(state, virar, 'absent 40', 1).pending).toBeUndefined()
  expect(reply(state, manager, 'status', 1).text).toContain('unavailable')
  const two = { ...virar, site: ['virar', 'saphale'] }
  expect(reply(state, two, 'summary', 1).text).toMatch(/Virar[^]*Saphale/)
  expect(reply(state, two, 'status palghar', 1).text).toContain('unavailable')
  expect(examples(state, two)[0]).toBe('status Virar')
})

test('a delivery needs a current code and site, with no payment or silent duplication', () => {
  const prompt = reply([], manager, 'Received 50 cement bags at Virar', 3, undefined, now)
  expect(prompt.save).toBeUndefined()
  expect(prompt.text).toContain('140 → 190')
  const yes = 'yes ' + prompt.pending!.code
  const act = reply([], manager, yes, 3, prompt.pending, now + 10).save!
  expect(act.bought).toEqual({ qty: 50, item: 'cement', site: 'virar' })
  expect(act.expense).toBeUndefined()
  expect(reply([], manager, yes, 4, prompt.pending, now).save).toBeUndefined()
  expect(reply([], manager, yes, 3, prompt.pending, now + 300000).save).toBeUndefined()
  expect(reply([], manager, 'yes 0000', 3, prompt.pending, now).save).toBeUndefined()
  expect(reply([], { ...virar, site: 'saphale' }, yes, 3, prompt.pending, now).save).toBeUndefined()
  expect(reply([], manager, 'cancel', 3, prompt.pending, now).pending).toBeUndefined()
  expect(reply([], manager, yes, 3).save).toBeUndefined()
})

test('invalid units, negative numbers, untracked materials and wrong sites cannot create updates', () => {
  for (const cmd of ['receive steel 8 bags', 'receive cement -2', 'receive cement 0', 'receive steel 1.5',
    'receive steel 1000001', 'received 5 cement bags at Saphale', 'receive constructor 1', 'receive cement 4 at']) {
    expect(reply([], virar, cmd, 1).pending, cmd).toBeUndefined()
  }
  expect(reply([], manager, 'receive steel 20 Dahanu', 1).text).toContain('does not track')
})

test('only current crew can be marked. Keep OT on half days and clear it for absences', () => {
  const state = ops.withMarkDetail([], 1, 'full', 3)
  expect(reply(state, virar, 'attendance', 1).text).toContain('1 Ramesh Yadav')
  expect(reply(state, virar, 'half 1', 1).pending?.action.marks?.[0]).toMatchObject({ status: 'half', otHours: 3 })
  expect(reply(state, virar, 'absent 1', 1).pending?.action.marks?.[0]).toMatchObject({ status: 'absent', otHours: 0 })
  const moved = ops.withMoves(state, 'saphale', 'mason', [1])
  expect(reply(moved, virar, 'absent 1', 1).pending).toBeUndefined()
  expect(reply([], manager, 'report ' + ops.sites([]).find(s => !s.attendance)!.id, 1).pending?.action.reported).toBeTruthy()
})

test('Marathi and Hindi commands accept local digits and confirm in the selected language', () => {
  for (const [lang, cmd, confirm] of [['mr', 'आले सिमेंट ५० विरार', 'हो'], ['hi', 'प्राप्त सीमेंट ५० विरार', 'हाँ']] as const) {
    const user = { ...virar, lang }
    const pending = reply([], user, cmd, 1).pending!
    expect(reply([], user, confirm + ' ' + pending.code, 1, pending).save?.bought?.qty).toBe(50)
    expect(reply([], user, examples([], user)[0], 1).text).toContain('विरार')
    expect(reply([], user, lang === 'hi' ? 'अनुपस्थित १' : 'गैरहजर १', 1).pending?.action.marks?.[0].status).toBe('absent')
  }
})
