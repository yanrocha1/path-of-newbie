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

/** `from`: null for a weapon that another took the place of. */
export type WeaponMove = {
  readonly piece: SeenPiece
  readonly from: OwnSlot | null
  readonly to: OwnSlot
}

/** Weapons of the person that the app keeps in the wrong set, or in none. What is in both hands goes
 *  together. `isSure`: nobody would keep them where they are. */
export type WeaponsToPlace = {
  readonly moves: readonly WeaponMove[]
  readonly isSure: boolean
}

type Mover = { readonly piece: SeenPiece; readonly places: readonly OwnSlot[] }

/** All that can go at once, each to a place that is empty by then, beside what it can be held with. */
function fitted(worn: readonly SeenPiece[], movers: readonly Mover[]): readonly WeaponMove[] {
  let now = worn.filter((one) => !movers.some(({ piece }) => piece === one))
  const moves: WeaponMove[] = []
  for (const mover of movers) {
    const { piece, places } = mover
    const to = places.find((slot) => {
      const [main, other] = FIRST.includes(slot) ? FIRST : SECOND
      const at = (hand: OwnSlot | undefined) => now.find((one) => one.slot === hand)
      const beside = at(slot === main ? other : main)?.kind ?? null
      return (
        !at(slot) &&
        (slot === main ? canHoldTogether(piece.kind, beside) : canHoldTogether(beside, piece.kind))
      )
    })
    if (!to) {
      // It stays, and is in the way of the others again.
      return fitted(
        worn,
        movers.filter((one) => one !== mover)
      )
    }
    now = [...now, { ...piece, slot: to }]
    moves.push({ piece, from: piece.slot, to })
  }
  return moves
}

export function weaponsToPlace(
  worn: readonly SeenPiece[],
  displaced: readonly SeenPiece[],
  goal: Held
): WeaponsToPlace | null {
  const from = (
    hands: readonly OwnSlot[],
    placesOf: (kind: CopiedKind | null) => readonly OwnSlot[]
  ): readonly Mover[] =>
    [...worn]
      // The main hand first: it says what goes in the other.
      .sort((a, b) => hands.indexOf(a.slot) - hands.indexOf(b.slot))
      .filter(({ slot, text }) => text && hands.includes(slot))
      .map((piece) => ({ piece, places: placesOf(piece.kind) }))
      .filter(({ places }) => places.length > 0)
  const forSecond = from(FIRST, (kind) => onlySecond(kind, goal))
  const sure = fitted(worn, forSecond)
  if (sure.length > 0) {
    return { moves: sure, isSure: true }
  }
  // The build may come to ask in the first set for what is in the second: that is never done alone.
  const forFirst = from(SECOND, (kind) =>
    askedIn(SECOND, kind, goal).length === 0 ? askedIn(FIRST, kind, goal) : []
  )
  const back = forFirst.length > 0 ? fitted(worn, [...forFirst, ...forSecond]) : []
  if (back.length > 0) {
    return { moves: back, isSure: false }
  }
  const open = goal['Weapon 1']
    ? []
    : fitted(
        worn,
        from(FIRST, (kind) => askedIn(SECOND, kind, goal))
      )
  if (open.length > 0) {
    return { moves: open, isSure: false }
  }
  if (worn.length === 0) {
    return null
  }
  for (const piece of displaced) {
    const [first, second] = [FIRST, SECOND].map((hands) => askedIn(hands, piece.kind, goal))
    // Asked for in both, it gave way to a newer one of its kind.
    const only = first!.length === 0 ? second! : second!.length === 0 ? first! : []
    const [lost] = piece.text ? fitted(worn, [{ piece, places: only }]) : []
    if (lost) {
      return { moves: [{ ...lost, from: null }], isSure: false }
    }
  }
  return null
}
