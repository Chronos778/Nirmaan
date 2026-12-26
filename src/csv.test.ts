import { expect, test } from 'vitest'
import crew from '../demo-csv/1-saphale-crew.csv?raw'
import mistakes from '../demo-csv/3-with-mistakes.csv?raw'
import { parseCsv, planImport } from './csv'
import * as ops from './ops'
import { settle } from './settle'

test('quotes, a byte order mark and semicolons are read', () => {
  expect(parseCsv('\uFEFFname;trade\r\n"Yadav; R";"say ""hi"""\r\n\r\n')).toEqual([['name', 'trade'], ['Yadav; R', 'say "hi"']])
})

test('the demo crew goes in whole, as one change that settles', () => {
  const plan = planImport([], crew)
  expect([plan.add.length, plan.skipped]).toEqual([8, []])
  const next = ops.withImport([], plan.add)
  expect(next).toHaveLength(1)
  expect((settle(next.map((a, i) => ({ ...a, id: `c${i}`, by: 'T', at: i })))[0] as ops.Entry).lost).toBeUndefined()
  expect(ops.everyone(next)).toHaveLength(ops.everyone([]).length + 8)
  // Loading the same file again adds nobody.
  expect(planImport(next, crew).add).toEqual([])
})

test('the file with mistakes says what is wrong with each line', () => {
  const plan = planImport([], mistakes)
  expect(plan.add.map((w) => w.name)).toEqual(['Sanjay Good', 'Yadav, Ramesh Jr'])
  expect(plan.skipped.map((s) => s.line)).toEqual([3, 4, 5, 6, 7, 8])
})

test('a file without the needed columns is refused', () => {
  expect(planImport([], 'a,b\n1,2').error).toBeTruthy()
})
