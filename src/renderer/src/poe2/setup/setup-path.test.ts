import { describe, expect, it } from 'vitest'
import { aiById } from '../ai/ai-registry'
import {
  countedPath,
  countedStep,
  setupPath,
  stepAfter,
  stepAfterSkipping,
  stepBefore
} from './setup-path'

const NOTHING = { connector: false, account: false }
const ALL = { connector: true, account: true }
const path = setupPath(aiById('claude'), null)

describe('the first-run path', () => {
  it('asks one thing per screen, in one line', () => {
    expect(path).toEqual([
      'name',
      'language',
      'spoilers',
      'ai',
      'connector',
      'account',
      'character',
      'play',
      'ready'
    ])
    expect(setupPath(aiById('opencode'), null)).not.toContain('account')
  })

  it('counts seven steps, with the program and the account inside the AI', () => {
    expect(countedPath(path)).toEqual([
      'name',
      'language',
      'spoilers',
      'ai',
      'character',
      'play',
      'ready'
    ])
    expect(countedStep('account')).toBe('ai')
    // From the preferences the AI is one piece, with nothing to count.
    expect(countedPath(setupPath(aiById('claude'), 'ai'))).toEqual(['ai'])
  })

  it('does not ask a name of who began before the app asked for one', () => {
    expect(setupPath(aiById('claude'), null, false)).toEqual(path.slice(1))
  })

  it('goes from the choice straight to the build when all is there', () => {
    expect(stepAfter(path, 'ai', ALL)).toBe('character')
    expect(stepAfter(path, 'ai', { connector: true, account: false })).toBe('account')
    expect(stepAfter(path, 'ai', NOTHING)).toBe('connector')
    expect(stepAfter(path, 'ready', ALL)).toBeNull()
  })

  it('goes back over what the app solved by itself', () => {
    expect(stepBefore(path, 'character', ALL)).toBe('ai')
    expect(stepBefore(path, 'account', { connector: true, account: false })).toBe('ai')
    expect(stepBefore(path, 'name', NOTHING)).toBeNull()
  })

  it('leaves the account for later along with the connector', () => {
    expect(stepAfterSkipping(path, 'ai', NOTHING)).toBe('character')
    expect(stepAfterSkipping(path, 'connector', NOTHING)).toBe('character')
    expect(stepAfterSkipping(path, 'account', { connector: true, account: false })).toBe(
      'character'
    )
  })

  it('reopens only its piece from the preferences', () => {
    expect(setupPath(aiById('chatgpt'), 'language')).toEqual(['language'])
    expect(setupPath(aiById('chatgpt'), 'ai')).toEqual(['ai', 'connector', 'account'])
    expect(stepAfter(setupPath(aiById('chatgpt'), 'ai'), 'ai', ALL)).toBeNull()
  })
})
