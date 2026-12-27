import { expect, it } from 'vitest'
import type { Poe2Account, Poe2LimitWindow } from '../../../../shared/poe2/accounts'
import { availableAt, usedPercent } from './accounts-store'

const NOW = 1_000
const account = (
  fiveHours: Poe2LimitWindow | null,
  week: Poe2LimitWindow | null = null
): Poe2Account => ({
  id: 'um',
  person: 'someone',
  ai: 'claude',
  name: 'um',
  email: null,
  plan: null,
  active: true,
  needsSignIn: false,
  old: false,
  limits: { fiveHours, week, readAt: 1, state: 'ok' }
})

it('does not hold on to a used-up limit whose return has passed', () => {
  expect(usedPercent(account({ usedPercent: 100, resetsAt: NOW + 1 }), NOW)).toBe(100)
  expect(usedPercent(account({ usedPercent: 100, resetsAt: NOW - 1 }), NOW)).toBeNull()
})

it('is available again only when every used-up window started over', () => {
  const five = { usedPercent: 100, resetsAt: NOW + 5 }
  expect(availableAt(account(five, { usedPercent: 10, resetsAt: NOW + 9 }), NOW)).toBe(NOW + 5)
  expect(availableAt(account(five, { usedPercent: 100, resetsAt: NOW + 9 }), NOW)).toBe(NOW + 9)
  expect(availableAt(account(five, { usedPercent: 100, resetsAt: null }), NOW)).toBeNull()
})
