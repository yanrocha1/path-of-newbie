import { describe, expect, it } from 'vitest'
import { companionChoices, companionInstructions } from './companion-choices'
import { BUILD_ADVICE } from './companion-text'

const told = (character: 'none' | 'build', language: 'pt' | 'en' = 'pt'): string =>
  companionInstructions(
    companionChoices({ character, build: 'key', language }),
    character === 'build' ? '{}' : null
  )

describe('what the AI is told', () => {
  it('stays short: every conversation pays for it', () => {
    expect(told('build').length).toBeLessThan(16_700)
    expect(told('none').length).toBeLessThan(11_800)
  })

  it('says each rule once', () => {
    const lines = told('build')
      .split('\n')
      .filter((line) => line.length > 20)
    expect(new Set(lines).size).toBe(lines.length)
    for (const once of [
      'never offer to change its screens',
      'Never act inside the game',
      '```poe2-swap'
    ]) {
      expect(told('build').split(once)).toHaveLength(2)
    }
  })

  // Each of these was once said by one part of the app and denied by another.
  it('does not deny what the app gives it', () => {
    const text = told('build')
    expect(text).not.toMatch(/You cannot (open|run|calculate)|cannot open sites/)
    expect(text).toContain('Never say that you cannot do something before a tool refused it')
    expect(text).toContain(
      'Only use_build and the clicks of the player on a card change the build in use'
    )
    expect(text).toContain('nor in an answer with offer_build')
  })

  // Each of these left a person without an answer, or with two that did not agree.
  it('answers what it can instead of stopping or saying it twice', () => {
    const text = told('build')
    expect(text).toContain('If one says reading is off, answer without them')
    expect(text).toContain('search the web before you answer')
    expect(text).toContain('one option for each notable of the build they lack')
    expect(text).toContain('Not for an item to put on now')
    expect(text).toContain('It measures the build, not the player')
    expect(text).toContain('A single piece they ask for by itself: link_to_item')
    expect(text).not.toContain('then stop:')
    expect(text).not.toContain('and the resistance penalty used')
  })

  it('teaches how to advise only when there is a build to advise on', () => {
    expect(told('build')).toContain(BUILD_ADVICE)
    expect(told('none')).not.toContain('poe2-swap')
    expect(told('none')).toContain('offer_build')
  })
})
