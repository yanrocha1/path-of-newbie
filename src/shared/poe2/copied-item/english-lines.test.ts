import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  AROUND,
  HERALD,
  HERALD_IN_BAG,
  TIMELESS,
  UNIQUE,
  WITH_ODD_LINE
} from '../../../main/poe2/live/own-jewels.test-support'
import { unknownLines } from './english-lines'
import { portugueseItems } from './portuguese-item'

const DATA = JSON.parse(
  readFileSync('src/main/poe2/item-language/data/portuguese.json', 'utf8')
) as Parameters<typeof portugueseItems>[0]

it('tells at once a line that is in none of the sentences of the game', () => {
  const unknownIn = unknownLines(DATA)
  expect(unknownIn(WITH_ODD_LINE)).toEqual(['Zorbles dance around you'])
  const detailed = HERALD.replace(
    '4% increased Attack Speed',
    '{ Suffix Modifier "of Mastery" (Tier: 1) — Attack, Speed }\n4(2-4)% increased Attack Speed'
  )
  for (const text of [HERALD, HERALD_IN_BAG, AROUND, UNIQUE, TIMELESS, detailed]) {
    expect(unknownIn(text)).toEqual([])
  }
  // Of the item, or of who sells it, and not of what it does.
  for (const aside of ['Note: ~price 1 exalted', 'Twice Corrupted', 'Unmodifiable']) {
    expect(unknownIn(`${HERALD}\n--------\n${aside}`)).toEqual([])
    expect(unknownIn(`${WITH_ODD_LINE}\n--------\n${aside}`)).toHaveLength(1)
  }
})

it('reads in Portuguese the limit and the radius of a jewel', () => {
  const text = [
    'Classe do Item: Joias',
    'Raridade: Raro',
    'Invented Star',
    'Esmeralda',
    '--------',
    'Limitado a: 1',
    'Raio: Grande',
    '--------',
    'Nível do Item: 80',
    '--------',
    'Velocidade de ataque aumentada em 4%'
  ].join('\n')
  const { text: english, missed } = portugueseItems(DATA)(text)
  expect(missed).toEqual([])
  expect(english).toContain('Limited to: 1\nRadius: Grande')
})
