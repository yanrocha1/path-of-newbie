import { describe, expect, it } from 'vitest'
import { freeModelChoices, freeModelLearns, freeModelToUse } from './free-models'

const list = (...ids: string[]) => ids.map((value) => ({ value, label: value }))
const DEEPSEEK = 'opencode/deepseek-v4.1-flash-free'
const PICKLE = 'opencode/big-pickle'
const ICEMAN = 'opencode/iceman-free'
const PAID = 'opencode/claude-opus-5-6'

describe('the free models', () => {
  it('begins with the one that keeps nothing, whatever the order of the catalogue', () => {
    expect(freeModelToUse(list(PAID, PICKLE, ICEMAN, DEEPSEEK))).toBe(DEEPSEEK)
  })

  it('keeps what the person picked while it exists', () => {
    expect(freeModelToUse(list(DEEPSEEK, PICKLE), PICKLE)).toBe(PICKLE)
    expect(freeModelToUse(list(DEEPSEEK, ICEMAN), PICKLE)).toBe(DEEPSEEK)
  })

  it('falls to another free one when the catalogue changes, and never to a paid one', () => {
    expect(freeModelToUse(list(PAID, ICEMAN, PICKLE))).toBe(PICKLE)
    expect(freeModelToUse(list(PAID, 'opencode/new-one-free'))).toBe('opencode/new-one-free')
    expect(freeModelToUse(list(PAID, 'other/some-free'))).toBeUndefined()
    expect(freeModelToUse(list(PAID, DEEPSEEK), PAID)).toBe(DEEPSEEK)
  })

  it('shows the known ones, or every free one when none of them is left', () => {
    const shown = (...ids: string[]) => freeModelChoices(list(...ids)).map(({ value }) => value)
    expect(shown(PAID, 'opencode/x-free', ICEMAN, DEEPSEEK)).toEqual([DEEPSEEK, ICEMAN])
    expect(shown(PAID, 'opencode/x-free', 'opencode/y-free')).toEqual([
      'opencode/x-free',
      'opencode/y-free'
    ])
  })

  it('says of all but the first that what is written may be used', () => {
    expect([DEEPSEEK, PICKLE, ICEMAN, 'opencode/x-free'].map(freeModelLearns)).toEqual([
      false,
      true,
      true,
      true
    ])
  })
})
