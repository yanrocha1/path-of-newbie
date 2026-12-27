import { describe, expect, it } from 'vitest'
import type { Poe2JudgedPlace } from '../engine/piece-judgement'
import { answerFor, unreadableText, withoutWarning } from './piece-judgement'

const NO_GAIN = {
  damage: 0,
  hits: 0,
  toughness: 0,
  minionToughness: null,
  area: null,
  speed: null,
  spiritUsed: null,
  manaCost: null
}
const change = (
  gain: Partial<Poe2JudgedPlace['change']['gain']>,
  rest: Partial<Omit<Poe2JudgedPlace['change'], 'gain'>> = {}
): Poe2JudgedPlace['change'] => ({
  gain: { ...NO_GAIN, ...gain },
  worse: [],
  better: [],
  lacks: null,
  ...rest
})
const now = { minion: false, levelShort: false }

describe('answerFor', () => {
  it.each([
    ['better', change({ damage: 0.05 })],
    ['better', change({}, { better: ['ChaosResist'] })],
    ['not-better', change({})],
    ['trade-off', change({ toughness: 0.1 }, { worse: ['FireResist'] })],
    // Nothing watched tells that the damage of skills added up by the person fell.
    ['trade-off', change({ damage: -0.05, toughness: 0.1 })],
    ['not-better', change({ damage: -0.15, toughness: 0.04 })],
    ['not-better', change({ damage: -0.05 }, { better: ['ChaosResist'] })],
    ['better-later', change({ damage: 0.05 }, { lacks: { str: 21 } })],
    ['trade-off', change({ damage: 0.05 }, { lacks: { spirit: 10 } })],
    ['better', change({}, { mends: { spirit: { was: 51, left: 0 } } })],
    ['better', change({}, { mends: { str: { was: 20, left: 5 } } })],
    ['trade-off', change({ toughness: -0.2 }, { mends: { spirit: { was: 51, left: 0 } } })],
    ['trade-off', change({}, { worse: ['Life'], mends: { dex: { was: 9, left: 0 } } })],
    ['not-better', change({ toughness: -0.2 }, { mends: { spirit: { was: 51, left: 40 } } })],
    ['trade-off', change({ toughness: -0.2 }, { mends: { spirit: { was: 93, left: 15 } } })],
    ['trade-off', change({ toughness: -0.2 }, { mends: { spirit: { was: 80, left: 40 } } })],
    ['better-later', change({}, { lacks: { int: 4 }, mends: { str: { was: 9, left: 0 } } })]
  ])('says %s', (answer, measured) => {
    expect(answerFor(measured, now)).toBe(answer)
  })

  it('waits for the level, and counts only the hits of minions', () => {
    expect(answerFor(change({ damage: 0.05 }), { ...now, levelShort: true })).toBe('better-later')
    expect(answerFor(change({ damage: 0.05 }), { ...now, minion: true })).toBe('not-better')
  })
})

describe('unreadableText', () => {
  it.each([
    [
      null,
      'Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\n+55 to maximum Life'
    ],
    ['other-language', 'Classe do Item: Anéis\nRaridade: Raro\nLaço\n--------\n+55 de Vida máxima'],
    ['not-equipment', 'Item Class: Skill Gems\nRarity: Gem\nDespair\n--------'],
    [
      'not-equipment',
      'Item Class: Waystones\nRarity: Rare\nDire Route\nWaystone (Tier 5)\n--------\nUnidentified'
    ],
    ['not-equipment', 'Item Class: Tablet\nRarity: Magic\nBreach Tablet\n--------\nItem Level: 70'],
    [null, 'Item Class: Rings\nRarity: Rare\nDoom Lo'],
    [null, 'Item Class: Tower Shields\nRarity: Rare\nDoom Ward\nBlacksteel Tower Shield\n--------'],
    ['unidentified', 'Rarity: Rare\r\nSapphire Ring\r\n--------\r\nUnidentified\r\n'],
    [
      'unidentified',
      'Rarity: Rare\r\nSapphire Ring\r\n--------\r\nUnidentified (Tier 5)\r\n--------'
    ],
    ['not-recognised', 'is this ring good?']
  ])('says %s', (reason, text) => {
    expect(unreadableText(text)).toBe(reason)
  })
})

describe('withoutWarning', () => {
  it('leaves the text as the game writes it for who can use the item', () => {
    const bow = 'Item Class: Bows\r\nRarity: Rare\r\nDoom Song\r\nWarmonger Bow\r\n--------\r\n'
    const warning = 'You cannot use this item. Its stats will be ignored\r\n--------\r\n'
    expect(withoutWarning(bow.replace('Doom', `${warning}Doom`))).toBe(bow)
    expect(withoutWarning(bow)).toBe(bow)
  })
})
