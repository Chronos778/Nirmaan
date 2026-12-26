import { expect, test, vi } from 'vitest'
import { checkConfig, openBudget } from './bot.js'
import { createPracticeBot } from './practice.js'

test('demo uses real reply limits and contact checks without granting access to company data', async ({ onTestFinished }) => {
  const contact = { site: 'virar', lang: 'en', name: 'Test' }
  const contacts = { '15550000001': contact, '15550000002': contact }
  const config = { verifyToken: 'verify', appSecret: 'secret', accessToken: 'token', phoneId: '1', noPaymentMethod: true, contacts }
  expect(() => checkConfig(config)).toThrow('Nirmaan')
  expect(() => checkConfig(config, { demo: true })).not.toThrow()
  expect(() => checkConfig({ ...config, noPaymentMethod: false }, { demo: true })).toThrow()
  const budget = openBudget(':memory:', 4)
  onTestFinished(() => budget.close())
  const send = vi.fn(async () => {})
  const handle = await createPracticeBot({ contacts, budget, send })
  const submit = (from, id, body) => handle({ from, id, text: { body }, timestamp: String(Math.floor(Date.now() / 1000)) })
  const last = () => send.mock.calls.at(-1)[1]
  await submit('15550000003', 'unlisted', 'status')
  expect(send).not.toHaveBeenCalled()
  await submit('15550000001', '1', 'receive cement 50')
  expect(last()).toMatch(/^Demo · Sample data/)
  await submit('15550000001', '2', last().match(/yes \d{4}/)[0])
  expect(last()).toContain('Saved')
  await submit('15550000001', '3', 'status')
  expect(last()).toContain('Cement (bags) 190')
  await submit('15550000002', '4', 'status')
  expect(last()).toContain('Cement (bags) 140')
  await submit('15550000001', '5', 'summary')
  expect(send).toHaveBeenCalledTimes(4)
})
