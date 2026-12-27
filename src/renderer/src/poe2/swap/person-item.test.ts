import { describe, expect, it } from 'vitest'
import { itemsIn } from './person-item'

const RING = `Item Class: Rings
Rarity: Rare
Pretend Loop
Sapphire Ring
--------
+35 to maximum Life`

describe('itemsIn', () => {
  it.each([
    ['a question alone', 'is this good?', []],
    ['an item between words', `is this good?\n${RING}\n\nor not?`, [RING]],
    ['Windows line ends', RING.replaceAll('\n', '\r\n'), [RING]],
    [
      'an offer without the class line',
      'Rarity: Rare\nPretend Loop',
      ['Rarity: Rare\nPretend Loop']
    ],
    ['the same item twice', `${RING}\n\n${RING}`, [RING]],
    ['two items glued', `${RING}\nRarity: Rare\nOther`, [RING, 'Rarity: Rare\nOther']]
  ])('finds %s', (_, message, items) => {
    expect(itemsIn(message).map(({ text }) => text)).toEqual(items)
  })

  it('goes over an empty line inside the item, and tells what it left out', () => {
    expect(itemsIn(RING.replace('Sapphire Ring', 'Sapphire Ring\n'))[0]).toEqual({
      text: RING,
      left: []
    })
    expect(itemsIn(`${RING}\n\n+20% to Fire Resistance\nis it good?`)[0]).toEqual({
      text: RING,
      left: ['+20% to Fire Resistance', 'is it good?']
    })
  })
})
