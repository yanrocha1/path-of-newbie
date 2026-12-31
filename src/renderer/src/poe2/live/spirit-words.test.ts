import { expect, it } from 'vitest'
import type { SpiritShort } from '../../../../shared/poe2/live'
import { textsIn } from '../i18n/texts'
import { ownNumbersNote } from './live-words'
import { spiritWords } from './spirit-words'

const SHORT: SpiritShort = {
  asked: 90,
  has: 60,
  off: [{ name: 'Herald of Ash', spirit: 30 }],
  unsure: false,
  of: 'mine'
}
const say = (change: Partial<SpiritShort> = {}): ReturnType<typeof spiritWords> =>
  spiritWords(textsIn('pt'), (name) => name, { ...SHORT, ...change })

it('says what to turn off or get', () => {
  expect(say()).toEqual({
    text: 'Não cabe todo o Spirit. Desligue Herald of Ash (30) ou consiga mais 30.',
    sure: true
  })
  expect(say({ off: [] }).text).toBe('Não cabe todo o Spirit. Consiga mais 30.')
  expect(say({ of: 'build' }).text).toMatch(/peças da build/)
})

it('never sends anybody to turn a skill off on what the app does not know', () => {
  for (const change of [{ unsure: true }, { of: 'some' }] as const) {
    expect(say(change)).toMatchObject({ sure: false })
    expect(say(change).text).not.toMatch(/Desligue/)
    // How much is asked and how much was counted: it is understood by itself.
    expect(say(change).text).toMatch(/pedem 90 de Spirit.*contou 60\. Veja no jogo/)
  }
})

it('is spoken of once: the note on the numbers leaves it out where it has a sentence', () => {
  const stats = { resources: { spirit: null } }
  const numbers = { ownPieces: 9, progress: 'unknown', stats } as Parameters<
    typeof ownNumbersNote
  >[1]
  expect(ownNumbersNote(textsIn('pt'), numbers)).toMatch(/Spirit/)
  expect(ownNumbersNote(textsIn('pt'), numbers, true)).toMatch(/Resistências: veja no jogo\.$/)
})
