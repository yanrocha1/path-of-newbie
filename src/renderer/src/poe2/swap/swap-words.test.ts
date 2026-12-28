import { expect, it } from 'vitest'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { textsIn } from '../i18n/texts'
import { REFUSAL_TEXT, sayRefusal } from './swap-words'

it('says every refusal with a name and without one, and never leaves a hole for it', () => {
  for (const language of ['pt', 'en'] as const) {
    const texts = textsIn(language)
    for (const reason of Object.keys(REFUSAL_TEXT) as (keyof typeof REFUSAL_TEXT)[]) {
      expect(sayRefusal(texts, ENGLISH_WORDS, { reason, name: 'Contagion' }), reason).not.toMatch(
        /[{}]/
      )
    }
    // What the engine refuses, and a name the game does not have, come without one.
    for (const reason of [
      'unknown-skill',
      'unknown-support',
      'unknown-point',
      'skill-off',
      'support-not-there'
    ] as const) {
      expect(sayRefusal(texts, ENGLISH_WORDS, { reason }), reason).not.toMatch(/[{}]| {2}| [.,]/)
    }
  }
})

it('says the name as the cards do, in the language of the game', () => {
  const words = {
    name: (kind: string, english: string) => (kind === 'gems' ? 'Contágio' : english),
    point: (id: number, english: string) => (id === 8 ? 'Novo Poder' : english)
  }
  const say = (refusal: Parameters<typeof sayRefusal>[2]): string =>
    sayRefusal(textsIn('pt'), words, refusal)
  expect(say({ reason: 'point-taken', name: 'New Power', node: 8 })).toBe(
    'A build já tem o ponto Novo Poder.'
  )
  expect(say({ reason: 'skill-off', name: 'Contagion' })).toBe(
    'A skill Contágio está desligada na sua build.'
  )
  // The lines of the item are as the person pasted them.
  expect(say({ reason: 'lines-missed', name: 'Contagion' })).toMatch(/: Contagion$/)
})
