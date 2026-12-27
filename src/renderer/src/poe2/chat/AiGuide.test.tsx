// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { aiById } from '../ai/ai-registry'
import { AiGuide } from './AiGuide'
import type { Account } from './use-account'

vi.mock('./AccountStep', () => ({ AccountStep: () => <p>the wait for the sign-in</p> }))
vi.mock('./use-account', () => ({ useNoticedProgress: () => {} }))

const guide = (notice: Account['notice']): void => {
  // The app still believes this account to be in: only the AI's program knows it was refused.
  const account = { notice, installed: true, begun: false, signedIn: true, blocked: null }
  render(<AiGuide ai={aiById('claude')} account={account as Account} />)
}

afterEach(cleanup)

it.each(['connecting', 'signInFailed', 'signInTimedOut'] as const)(
  'shows the sign-in of an account the program refused: %s',
  (notice) => {
    guide(notice)
    expect(screen.getByText('the wait for the sign-in')).toBeTruthy()
  }
)

it('has nothing left to show once the account is in', () => {
  guide('none')
  expect(screen.queryByText('the wait for the sign-in')).toBeNull()
})
