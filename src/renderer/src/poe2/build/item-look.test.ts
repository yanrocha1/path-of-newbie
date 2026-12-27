import { describe, expect, it } from 'vitest'
import type { Poe2BuildItem } from '../../../../shared/poe2/build'
import { charmPlaces, charmsInBelt, itemKind, shortName } from './item-look'

const item = (fields: Partial<Poe2BuildItem>): Poe2BuildItem =>
  ({ name: '', base: '', rarity: 'RARE', lines: [], ...fields }) as Poe2BuildItem

describe('itemKind', () => {
  it('knows the kind from the base, with or without a magic item affixes', () => {
    expect(itemKind('Withered Wand')).toBe('wand')
    expect(itemKind('Prudent Giant Life Flask of the Continuous')).toBe('lifeFlask')
    expect(itemKind('Sapphire Charm')).toBe('charm')
    expect(itemKind('Ancient Buckler')).toBe('buckler')
    expect(itemKind('Something made up')).toBeNull()
  })
})

describe('shortName', () => {
  it('uses the base for magic items and the own name for rares', () => {
    const written = 'Dense Giant Mana Flask of the Practitioner'
    expect(shortName(item({ rarity: 'MAGIC', name: written, base: written }))).toBe(
      'Giant Mana Flask'
    )
    expect(shortName(item({ name: 'Plague Coil', base: 'Ruby Ring' }))).toBe('Plague Coil')
  })
})

describe('charmPlaces', () => {
  it('adds up the places the worn pieces give, at most three', () => {
    expect(charmPlaces([])).toBe(0)
    expect(charmPlaces([item({ lines: ['Has 1 Charm Slot', '+16 to Armour'] })])).toBe(1)
    expect(
      charmPlaces([item({ lines: ['Has 2 Charm Slots'] }), item({ lines: ['+1 Charm Slot'] })])
    ).toBe(3)
    expect(charmPlaces([item({ lines: ['Has 3 Charm Slots', '+1 Charm Slot'] })])).toBe(3)
    expect(
      charmPlaces([
        item({ lines: ['Charms applied to you have 100% increased Effect per empty Charm slot'] })
      ])
    ).toBe(0)
  })
})

describe('charmsInBelt', () => {
  const belt = (worn: readonly number[], limit: number | null, written: number) =>
    charmsInBelt([1, 2, 3], (slot) => worn.includes(slot), limit, written)

  it('believes the engine over the lines of the pieces', () => {
    expect(belt([1, 2, 3], 3, 2)).toEqual({ places: [1, 2, 3], leftOut: 0 })
    expect(belt([1, 2, 3], 2, 2)).toEqual({ places: [1, 2], leftOut: 1 })
    expect(belt([2], 1, 1)).toEqual({ places: [2], leftOut: 0 })
    expect(belt([1], 2, 1)).toEqual({ places: [1, 2], leftOut: 0 })
  })

  it('calls none left out before the engine answers', () => {
    expect(belt([1, 2, 3], null, 2)).toEqual({ places: [1, 2, 3], leftOut: 0 })
    expect(belt([1], null, 2)).toEqual({ places: [1, 2], leftOut: 0 })
    expect(belt([], null, 0)).toEqual({ places: [], leftOut: 0 })
  })
})
