import type { Poe2Build, Poe2BuildItem } from '../build'
import { fileSlot, wornItem, type BuildSelection } from '../build/build-view'
import { itemKind } from '../build/item-kinds'
import { itemByItself } from '../copied-item'
import { ITEM_SLOTS, type ItemSlot } from '../highlight-targets'
import { canHoldTogether, type SeenPiece } from './own-pieces'
import type { WeaponSet } from './said-rooms'

export type { WeaponSet }
export const WEAPON_SETS = [1, 2] as const

/** What the person wears in a place: never a piece of the build. Only the hands change with the set. */
export const ownPieceIn = (
  worn: readonly SeenPiece[],
  weaponSet: WeaponSet,
  slot: ItemSlot
): SeenPiece | null => worn.find((one) => one.slot === fileSlot({ weaponSet }, slot)) ?? null

/** What the build asks for in a place at one stage: never a piece of the person. */
export const goalItemIn = (
  build: Poe2Build,
  selection: BuildSelection,
  weaponSet: WeaponSet,
  slot: ItemSlot
): Poe2BuildItem | null => wornItem(build, { ...selection, weaponSet }, slot)

/** Whether there is anything to see in the second set of weapons, the build's or the person's. */
export const hasSecondSet = (
  build: Poe2Build | null,
  selection: BuildSelection | null,
  worn: readonly SeenPiece[]
): boolean =>
  (['weapon', 'offhand'] as const).some(
    (slot) =>
      ownPieceIn(worn, 2, slot) !== null ||
      (build && selection && goalItemIn(build, selection, 2, slot)) != null
  )

/** The other hand is no mystery beside a weapon that takes both. */
export const isHandTaken = (
  worn: readonly SeenPiece[],
  weaponSet: WeaponSet,
  slot: ItemSlot
): boolean => {
  const weapon = slot === 'offhand' ? ownPieceIn(worn, weaponSet, 'weapon') : null
  return (
    weapon?.kind != null &&
    (['shield', 'focus', 'quiver', 'sceptre', 'dagger'] as const).every(
      (kind) => !canHoldTogether(weapon.kind, kind)
    )
  )
}

const isUnique = ({ rarity }: Poe2BuildItem): boolean => rarity === 'UNIQUE' || rarity === 'RELIC'

/** Whether the person's piece is what the build asks for there. A unique goes by its name; of any other
 *  the name says nothing, so it goes by what it gives. */
export function isAsAsked(own: SeenPiece, goal: Poe2BuildItem): boolean {
  if (isUnique(goal)) {
    return own.rarity === 'unique' && own.name === goal.name
  }
  const isSameBase = goal.base === (own.base ?? own.name)
  if (isSameBase && own.name === goal.name) {
    return true
  }
  const kind = itemKind(goal.base)
  if (own.kind !== null && kind !== null && own.kind !== kind) {
    return false
  }
  const meets = own.text && itemByItself(own.text, { slot: null, why: 'unknown' }, goal).alone.meets
  // With nothing the app can weigh, the same base is all that is asked.
  return meets ? meets === 'all' : isSameBase
}

/** Either ring and any charm serves, whichever place it is in. */
const ALIKE: readonly (readonly ItemSlot[])[] = [
  ['ring1', 'ring2'],
  ['charm1', 'charm2', 'charm3']
]
const GROUPS: readonly (readonly ItemSlot[])[] = [
  ...ALIKE,
  ...ITEM_SLOTS.filter((slot) => !ALIKE.flat().includes(slot)).map((slot) => [slot])
]

/** The places where the person has a piece and it is not yet the one the build names. A place the build
 *  says nothing of, or where the person's piece is not known, is never one of them. */
export function stillToChange(
  ownIn: (slot: ItemSlot) => SeenPiece | null,
  goalIn: (slot: ItemSlot) => Poe2BuildItem | null
): ReadonlySet<ItemSlot> {
  const found = new Set<ItemSlot>()
  for (const group of GROUPS) {
    const left = new Map(
      group.flatMap((slot) => {
        const own = ownIn(slot)
        return own ? [[slot, own] as const] : []
      })
    )
    const serves = (at: ItemSlot, goal: Poe2BuildItem): boolean => {
      const own = left.get(at)
      return own !== undefined && isAsAsked(own, goal)
    }
    const asked = group.flatMap((slot) => {
      const goal = goalIn(slot)
      return goal ? [{ slot, goal }] : []
    })
    // Each in its own place first, so that a pair is never crossed for nothing.
    const apart = asked.filter(({ slot, goal }) => !(serves(slot, goal) && left.delete(slot)))
    const unmet = apart.filter(({ goal }) => {
      const other = group.find((slot) => serves(slot, goal))
      return !(other && left.delete(other))
    })
    for (const { slot } of unmet) {
      const at = left.has(slot) ? slot : [...left.keys()][0]
      if (at) {
        left.delete(at)
        found.add(at)
      }
    }
  }
  return found
}
