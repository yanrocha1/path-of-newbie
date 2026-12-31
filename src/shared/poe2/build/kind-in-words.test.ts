import { expect, it } from 'vitest'
import { kindInWords } from './kind-in-words'

it.each([
  ['Weapon 1', ['Rare Quarterstaff\nPhysical damage'], 'quarterstaff', 'Rare Quarterstaff'],
  ['Weapon 1', ['Bastão raro:\nDano físico'], 'quarterstaff', 'Bastão raro'],
  ['Weapon 2', ['Energy shield first, on any focus you find by then'], 'focus', null],
  ['Weapon 2', ['As much energy shield as you can buy'], null, null],
  ['Weapon 1', ['Two-handed mace'], 'twoHandMace', 'Two-handed mace'],
  ['Weapon 1', ['Bow or crossbow'], null, 'Bow or crossbow'],
  ['Weapon 1', ['Never a bow'], null, null],
  ['Weapon 1', ['Goes with the ring'], null, null],
  ['Ring 1', ['Rare Ring', 'Life'], 'ring', 'Rare Ring'],
  ['Boots', ['Movement speed first'], null, null]
])('%s: %j asks for %s, called %s', (place, texts, kind, name) => {
  expect(kindInWords(texts, place)).toEqual({ kind, name })
})
