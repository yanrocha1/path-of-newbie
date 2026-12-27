import { describe, expect, it } from 'vitest'
import {
  accountNotice,
  isSignedIn,
  signInOutcome,
  whyNotSend,
  type AccountFacts
} from './account-notice'

const READY: AccountFacts = {
  installed: true,
  refused: null,
  online: true,
  signIn: 'idle',
  signedIn: true,
  expired: false,
  usedPercent: null
}

describe('accountNotice', () => {
  it.each([
    [{}, 'none'],
    [{ installed: null, signedIn: null }, 'none'],
    [{ installed: false }, 'notInstalled'],
    [{ refused: 'outdated' }, 'outdated'],
    [{ refused: 'wontStart', signedIn: false }, 'wontStart'],
    [{ signedIn: false }, 'signedOut'],
    [{ signIn: 'timedOut', signedIn: false }, 'signInTimedOut'],
    [{ signIn: 'codeRefused', signedIn: false }, 'signInCodeRefused'],
    [{ expired: true }, 'signInExpired'],
    [{ signIn: 'cancelled', signedIn: false }, 'signInCancelled'],
    [{ online: false }, 'offline'],
    [{ usedPercent: 100 }, 'limitReached']
  ] as const)('%j says %s', (facts, expected) => {
    expect(accountNotice({ ...READY, ...facts })).toBe(expected)
  })

  it('says why a send can only fail, the next step first', () => {
    expect(whyNotSend('signedOut', true)).toBe('waitAccount')
    expect(whyNotSend('notInstalled', false)).toBe('waitConnector')
    expect(whyNotSend('none', false)).toBe('waitOnline')
    expect(whyNotSend('limitReached', true)).toBeNull()
  })

  it('does not blame the internet when the program cannot say whose the account is', () => {
    expect(signInOutcome(new Error('Claude did not say whose the account is.'))).toBe(
      'unidentified'
    )
    expect(accountNotice({ ...READY, signIn: 'unidentified' })).toBe('signInUnidentified')
  })

  it('tells a cancelled sign-in from a missing program', () => {
    expect(signInOutcome(new Error('Codex sign-in was cancelled.'))).toBe('cancelled')
    expect(signInOutcome(new Error('Claude Code CLI not found. Install'))).toBe('notInstalled')
    expect(signInOutcome(new Error('Claude sign-in was denied. Please try again.'))).toBe(
      'cancelled'
    )
    expect(signInOutcome(new Error('Codex sign-in took too long to finish.'))).toBe('timedOut')
    expect(
      signInOutcome(new Error('Claude did not accept that code. Start the sign-in again.'))
    ).toBe('codeRefused')
    expect(signInOutcome(new Error('boom'))).toBe('failed')
  })

  it('takes an unknown or expired login for no login', () => {
    expect(isSignedIn({ ...READY, signedIn: null })).toBe(false)
    expect(isSignedIn(READY)).toBe(true)
    expect(isSignedIn({ ...READY, expired: true })).toBe(false)
  })
})
