import { expect, test } from 'vitest'
import { explain, problem } from './cloud'

const fault = (message: string, status: number) => problem({ name: 'AuthRetryableFetchError', message, status })

test('a lost connection is told apart from a server fault', () => {
  expect(fault('Failed to fetch', 0).code).toBe('offline')
  expect(fault('Gateway timeout', 504).code).toBe('server')
})

test('an email that could not be sent says so', () => {
  const p = fault('Error sending confirmation email', 500)
  expect(p.code).toBe('email_not_sent')
  expect(explain(p)).toMatch(/couldn't send the email/)
  expect(fault('Error sending recovery email', 500).code).toBe('email_not_sent')
})
