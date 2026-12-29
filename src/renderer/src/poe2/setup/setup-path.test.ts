import { describe, expect, it } from 'vitest'
import { aiById } from '../ai/ai-registry'
import { setupPath, stepAfter, stepAfterSkipping, stepBefore } from './setup-path'

const NOTHING = { connector: false, account: false }
const ALL = { connector: true, account: true }
const path = setupPath(aiById('claude'), null)

describe('the first-run path', () => {
  it('goes from the choice straight to the bot when all is there', () => {
    expect(stepAfter(path, 'ai', ALL)).toBe('bot')
    expect(stepAfter(path, 'ai', { connector: true, account: false })).toBe('account')
    expect(stepAfter(path, 'ai', NOTHING)).toBe('connector')
    expect(stepAfter(path, 'ready', ALL)).toBeNull()
    expect(setupPath(aiById('opencode'), null)).not.toContain('account')
  })

  it('steps over all that is about an AI, both ways, for who wants none', () => {
    const without = { ...NOTHING, withoutAi: true }
    expect(stepAfter(path, 'want', without)).toBe('character')
    expect(stepBefore(path, 'character', without)).toBe('want')
  })

  it('goes back over what the app solved by itself', () => {
    expect(stepBefore(path, 'bot', ALL)).toBe('ai')
    expect(stepBefore(path, 'account', { connector: true, account: false })).toBe('ai')
    expect(stepBefore(path, 'want', NOTHING)).toBeNull()
  })

  it('leaves the account for later along with the connector', () => {
    expect(stepAfterSkipping(path, 'connector', NOTHING)).toBe('bot')
    expect(stepAfterSkipping(path, 'account', { connector: true, account: false })).toBe('bot')
  })

  it('reopens only its piece from the preferences', () => {
    expect(setupPath(aiById('chatgpt'), 'ai')).toEqual(['ai', 'connector', 'account'])
    expect(stepAfter(setupPath(aiById('chatgpt'), 'ai'), 'ai', ALL)).toBeNull()
  })
})
