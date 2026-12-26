import { describe, expect, it } from 'vitest'
import { cleanBill } from './billread'

describe('cleanBill', () => {
  it('keeps what the form can take', () => {
    expect(cleanBill({ amount: '48,500', what: '  Shree Traders, cement ', date: '2027-01-05' }, '2026-12-26'))
      .toEqual({ amount: 48500, what: 'Shree Traders, cement', date: '2027-01-05' })
  })
  it('drops what it cannot', () => {
    expect(cleanBill({ amount: -5, what: 7, date: '2026-12-01' }, '2026-12-26')).toEqual({})
    expect(cleanBill({ amount: 'about ten', date: '2028-01-01' }, '2026-12-26')).toEqual({})
    expect(cleanBill({ amount: 500, date: '2027-02-31' }, '2026-12-26')).toEqual({ amount: 500 })
    expect(cleanBill(null, '2026-12-26')).toEqual({})
  })
})
