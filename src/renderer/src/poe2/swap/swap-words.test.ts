import { expect, it } from 'vitest'
import { textsIn } from '../i18n/texts'
import { REFUSAL_TEXT, sayRefusal } from './swap-words'

it('says every refusal with a name and without one, and never leaves a hole for it', () => {
  for (const language of ['pt', 'en'] as const) {
    const texts = textsIn(language)
    for (const reason of Object.keys(REFUSAL_TEXT) as (keyof typeof REFUSAL_TEXT)[]) {
      expect(sayRefusal(texts, { reason, name: 'Contagion' }), reason).not.toMatch(/[{}]/)
    }
    // What the engine refuses, and a name the game does not have, come without one.
    for (const reason of [
      'unknown-skill',
      'unknown-support',
      'unknown-point',
      'skill-off',
      'support-not-there'
    ] as const) {
      expect(sayRefusal(texts, { reason }), reason).not.toMatch(/[{}]| {2}| [.,]/)
    }
  }
})
