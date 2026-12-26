import { expect, test } from 'vitest'
import { pickView } from './view'

test('the screen decides until someone chooses', () => {
  expect(pickView('', null, 1280)).toBe('office')
  expect(pickView('', null, 375)).toBe('phone')
  expect(pickView('', 'phone', 1280)).toBe('phone')
  expect(pickView('', 'office', 375)).toBe('office')
})

test('the office link always opens the office, and other addresses do not matter', () => {
  expect(pickView('#office', 'phone', 375)).toBe('office')
  expect(pickView('#access_token=x', 'nonsense', 375)).toBe('phone')
})
