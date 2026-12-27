import { describe, expect, it } from 'vitest'
import { known, plan, type Where } from './assistant'
import * as ops from '../domain/ops'
import { quick } from './quick'

const where: Where = { state: [], sites: ops.sites([]), money: true, office: true }
const got = (text: string) => {
  const raw = quick(text, known(where), 'en')
  return raw ? plan(raw, where) : null
}

describe('quick', () => {
  it('handles the everyday commands with no AI', () => {
    expect(got('Call everyone and say today is a holiday due to heavy rains.')).toMatchObject({ kind: 'call', message: 'Today is a holiday because of heavy rain. Please do not come to work.' })
    expect(got('आज बारिश की वजह से छुट्टी है, सबको बता दो')).toMatchObject({ kind: 'call', lang: 'hi' })
    expect(got('All present in Virar except Nilesh')).toMatchObject({ kind: 'sheet', sheet: { kind: 'attendance', site: 'virar' } })
    expect(got('who is absent today?')).toMatchObject({ kind: 'answer' })
    expect(got('how much money is left')).toMatchObject({ kind: 'answer', sheet: { kind: 'cash' } })
    expect(got('40 bags of cement arrived at Boisar')).toMatchObject({ kind: 'change' })
    expect(got('Virar is 60 percent done')).toMatchObject({ kind: 'change' })
    expect(got('Boisar needs two more helpers')).toMatchObject({ kind: 'change' })
    expect(got('stop work at Dahanu for 2 days, no power')).toMatchObject({ kind: 'change' })
    expect(got('open the daily summary')).toMatchObject({ kind: 'sheet', sheet: { kind: 'summary' } })
    expect(got('call everyone')).toMatchObject({ kind: 'sheet', sheet: { kind: 'calls' } })
  })
  it('does not stop work for a holiday that is tomorrow', () => {
    expect(got('tell everyone tomorrow is a holiday')).toMatchObject({ kind: 'call', stop: null })
  })
  it('gives up rather than guess', () => {
    expect(got('what is the weather on mars')).toBeNull()
    expect(got('   ')).toBeNull()
  })
})
