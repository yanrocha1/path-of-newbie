import type { Poe2Build } from '../build'
import { itemKind } from '../build/item-kinds'
import { selectionAtLevel } from '../build/phases'
import type { CopiedKind } from '../copied-item'
import { canHoldTogether, OWN_SLOTS, placesFor, type OwnSlot, type SeenPiece } from './own-pieces'
import type { Held } from './own-places'

const FIRST: readonly OwnSlot[] = ['Weapon 1', 'Weapon 2']
const SECOND: readonly OwnSlot[] = ['Weapon 1 Swap', 'Weapon 2 Swap']

/** The kind of what the build has in each place, at the stage of this level. */
export function kindsIn(build: Poe2Build, level: number | null): Held {
  const { itemSetId } = selectionAtLevel(build, level)
  const slots = build.sets.items.find(({ id }) => id === itemSetId)?.slots ?? {}
  return Object.fromEntries(
    OWN_SLOTS.map((slot) => [slot, slots[slot] && itemKind(slots[slot].base)])
  )
}

const askedIn = (hands: readonly OwnSlot[], kind: CopiedKind | null, goal: Held) =>
  hands.filter((slot) => kind && goal[slot] === kind && placesFor(kind).includes(slot))

/** The places of the second set, when the build asks for this kind there and for another in the first.
 *  A build that does not say the weapon of the first set leaves it open. */
export const onlySecond = (kind: CopiedKind | null, goal: Held): readonly OwnSlot[] =>
  goal['Weapon 1'] && askedIn(FIRST, kind, goal).length === 0 ? askedIn(SECOND, kind, goal) : []

/** A weapon of the person that the app keeps in the wrong set, or in none. `from`: null for one that
 *  another took the place of. `isSure`: nobody would keep it where it is. */
export type WeaponToPlace = {
  readonly piece: SeenPiece
  readonly from: OwnSlot | null
  readonly to: OwnSlot
  readonly isSure: boolean
}

export function weaponToPlace(
  worn: readonly SeenPiece[],
  displaced: readonly SeenPiece[],
  goal: Held
): WeaponToPlace | null {
  const at = (slot: OwnSlot): SeenPiece | undefined => worn.find((one) => one.slot === slot)
  /** Empty, and beside something it can be held with. */
  const free = (places: readonly OwnSlot[], kind: CopiedKind | null): OwnSlot | undefined =>
    places.find((slot) => {
      const [main, other] = FIRST.includes(slot) ? FIRST : SECOND
      const beside = at(slot === main ? other! : main!)?.kind ?? null
      return (
        !at(slot) && (slot === main ? canHoldTogether(kind, beside) : canHoldTogether(beside, kind))
      )
    })
  const held = worn.filter(({ slot, text }) => text && FIRST.includes(slot))
  const place = (piece: SeenPiece, places: readonly OwnSlot[], isSure: boolean) => {
    const to = free(places, piece.kind)
    return to ? [{ piece, from: piece.slot, to, isSure }] : []
  }
  const [sure] = held.flatMap((one) => place(one, onlySecond(one.kind, goal), true))
  if (sure) {
    return sure
  }
  const [open] = goal['Weapon 1']
    ? []
    : held.flatMap((one) => place(one, askedIn(SECOND, one.kind, goal), false))
  if (open) {
    return open
  }
  if (worn.length === 0) {
    return null
  }
  const [lost] = displaced.flatMap((piece) => {
    const [first, second] = [FIRST, SECOND].map((hands) => askedIn(hands, piece.kind, goal))
    // Asked for in both, it gave way to a newer one of its kind.
    const only = first!.length === 0 ? second! : second!.length === 0 ? first! : []
    return piece.text ? place(piece, only, false) : []
  })
  return lost ? { ...lost, from: null } : null
}
