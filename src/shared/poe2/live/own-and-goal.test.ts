import { expect, it } from 'vitest'
import type { Poe2Build, Poe2BuildItem } from '../build'
import { headOfItem } from '../copied-item'
import type { ItemSlot } from '../highlight-targets'
import {
  goalItemIn,
  hasSecondSet,
  isAsAsked,
  isHandTaken,
  ownPieceIn,
  stillToChange
} from './own-and-goal'
import type { OwnSlot, SeenPiece } from './own-pieces'

const asked = (base: string, more: Partial<Poe2BuildItem> = {}): Poe2BuildItem => ({
  id: base,
  name: base,
  base,
  rarity: 'RARE',
  itemLevel: null,
  levelReq: null,
  quality: null,
  corrupted: false,
  enchantLines: [],
  runeLines: [],
  implicitLines: [],
  explicitLines: more.lines ?? [],
  lines: [],
  ...more
})
const copied = (slot: OwnSlot, itemClass: string, head: string, lines = ''): SeenPiece => {
  const text = `Item Class: ${itemClass}\nRarity: ${head}\n--------\nItem Level: 70\n--------\n${lines}`
  const { name, base, kind, rarity } = headOfItem(text)
  return { slot, name, base, kind, rarity, text }
}

const BUILD = {
  sets: {
    items: [
      {
        id: '1',
        slots: {
          'Weapon 1': asked('Cinquedea'),
          'Weapon 1 Swap': asked('Crude Bow'),
          Helmet: asked('Iron Crown')
        }
      }
    ]
  }
} as unknown as Poe2Build
const STAGE = { itemSetId: '1', skillSetId: '1', treeIndex: 1, weaponSet: 1 } as const
const DAGGER = copied('Weapon 1', 'Daggers', 'Rare\nInvented Fang\nCinquedea')
const BOW = copied('Weapon 1 Swap', 'Bows', 'Rare\nInvented Song\nCrude Bow')
const RING = copied('Ring 1', 'Rings', 'Rare\nInvented Loop\nSapphire Ring')

it('reads the two apart, and only the hands change with the set', () => {
  const worn = [DAGGER, BOW, RING]
  expect([1, 2].map((set) => ownPieceIn(worn, set as 1 | 2, 'weapon'))).toEqual([DAGGER, BOW])
  expect([1, 2].map((set) => ownPieceIn(worn, set as 1 | 2, 'ring1'))).toEqual([RING, RING])
  const goal = (set: 1 | 2, slot: ItemSlot) => goalItemIn(BUILD, STAGE, set, slot)?.base ?? null
  expect([goal(1, 'weapon'), goal(2, 'weapon')]).toEqual(['Cinquedea', 'Crude Bow'])
  expect([goal(1, 'helmet'), goal(2, 'helmet')]).toEqual(['Iron Crown', 'Iron Crown'])
  // What one side lacks never comes from the other.
  expect(ownPieceIn(worn, 1, 'helmet')).toBeNull()
  expect(goal(1, 'ring1')).toBeNull()
})

it('knows of a second set from the build or from the person', () => {
  expect(hasSecondSet(BUILD, STAGE, [])).toBe(true)
  expect(hasSecondSet(null, null, [DAGGER])).toBe(false)
  expect(hasSecondSet(null, null, [DAGGER, BOW])).toBe(true)
})

it('knows that a weapon of two hands leaves none for another piece', () => {
  const staff = copied('Weapon 1', 'Quarterstaves', 'Rare\nInvented Branch\nWrapped Quarterstaff')
  expect(isHandTaken([staff], 1, 'offhand')).toBe(true)
  expect(isHandTaken([staff], 2, 'offhand')).toBe(false)
  expect(isHandTaken([DAGGER], 1, 'offhand')).toBe(false)
})

it('goes by the name of a unique, and by what any other gives', () => {
  const crown = asked('Iron Crown', { rarity: 'UNIQUE', name: 'Invented Crown' })
  const unique = (name: string) => copied('Helmet', 'Helmets', `Unique\n${name}\nIron Crown`)
  expect(isAsAsked(unique('Invented Crown'), crown)).toBe(true)
  expect(isAsAsked(unique('Another Crown'), crown)).toBe(false)
  const lines = ['+40 to maximum Life']
  const ring = asked('Sapphire Ring', { lines, explicitLines: lines })
  const with_ = (life: number) =>
    copied('Ring 1', 'Rings', 'Rare\nInvented Loop\nSapphire Ring', `+${life} to maximum Life`)
  expect(isAsAsked(with_(55), ring)).toBe(true)
  expect(isAsAsked(with_(12), ring)).toBe(false)
})

const marked = (
  own: Partial<Record<ItemSlot, SeenPiece>>,
  goal: Partial<Record<ItemSlot, Poe2BuildItem>>
): readonly ItemSlot[] => [
  ...stillToChange(
    (slot) => own[slot] ?? null,
    (slot) => goal[slot] ?? null
  )
]

it('marks a place only when both the build and the person say their piece', () => {
  expect(marked({ weapon: BOW }, {})).toEqual([])
  expect(marked({}, { weapon: asked('Cinquedea') })).toEqual([])
  expect(marked({ weapon: BOW }, { weapon: asked('Cinquedea') })).toEqual(['weapon'])
  expect(marked({ weapon: DAGGER }, { weapon: asked('Cinquedea') })).toEqual([])
})

it('takes either ring for the one asked in the other place', () => {
  const amethyst = copied('Ring 2', 'Rings', 'Rare\nInvented Band\nAmethyst Ring')
  const crossed = { ring1: amethyst, ring2: RING }
  expect(marked(crossed, { ring1: asked('Sapphire Ring') })).toEqual([])
  const both = { ring1: asked('Sapphire Ring'), ring2: asked('Ruby Ring') }
  expect(marked(crossed, both)).toEqual(['ring1'])
})
