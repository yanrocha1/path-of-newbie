import { expect, it } from 'vitest'
import type { Poe2Build } from '../../../shared/poe2/build'
import { headOfItem } from '../../../shared/poe2/copied-item'
import { knownUnidentified } from './unidentified-known'

const TEXT = `Item Class: Bows
Rarity: Magic
Superior Crude Bow
--------
Quality: +10% (augmented)
--------
Requires: Level 11, 26 Dex
--------
Item Level: 12
--------
Unidentified`
const buildWith = (...bases: string[]): Poe2Build =>
  ({
    sets: { items: [{ id: 1, slots: { 'Weapon 1': { base: bases[0] }, Ring: { base: 'x' } } }] }
  }) as unknown as Poe2Build

it('tells the item level, what it asks and whether the build uses that kind of weapon', () => {
  const head = headOfItem(TEXT)
  expect(knownUnidentified(TEXT, head, buildWith('Crude Bow'), 13)).toEqual({
    itemLevel: 12,
    asks: 11,
    has: 13,
    suits: true
  })
  expect(knownUnidentified(TEXT, head, buildWith('Alloy Crossbow'), null)).toMatchObject({
    has: null,
    suits: false
  })
})

it('says nothing of the build when it cannot know', () => {
  expect(knownUnidentified(TEXT, headOfItem(TEXT), buildWith('Something New'), 2).suits).toBeNull()
  expect(knownUnidentified(TEXT, headOfItem(TEXT), null, 2).suits).toBeNull()
  const ring = 'Item Class: Rings\nRarity: Rare\nSapphire Ring\n--------\nUnidentified'
  expect(knownUnidentified(ring, headOfItem(ring), buildWith('Crude Bow'), 2)).toEqual({
    itemLevel: null,
    asks: null,
    has: 2,
    suits: null
  })
})
