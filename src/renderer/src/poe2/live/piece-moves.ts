import type { CopiedKind } from '../../../../shared/poe2/copied-item'
import { canHoldTogether, usualPlaces, type OwnSlot } from '../../../../shared/poe2/live'

type InPlace = { readonly slot: OwnSlot; readonly kind: CopiedKind | null }

/** Where else the piece in this place may go. What was copied for that place has to fit in this one. */
export function movesOf(copied: readonly InPlace[], from: OwnSlot): readonly OwnSlot[] {
  const piece = copied.find(({ slot }) => slot === from)
  return usualPlaces(piece?.kind ?? null).filter((place) => {
    const there = copied.find(({ slot }) => slot === place)
    return place !== from && (!there || usualPlaces(there.kind).includes(from))
  })
}

/** The piece copied last stays, and what cannot be held with it leaves the other hand, as in the game. */
export function heldTogether<T extends InPlace>(copied: readonly T[]): readonly T[] {
  const last = copied.at(-1)
  const [main, other] = (['Weapon 1', 'Weapon 2'] as const).map((hand) =>
    copied.find(({ slot }) => slot === hand)
  )
  return main && other && !canHoldTogether(main.kind, other.kind)
    ? copied.filter((one) => one === last || (one !== main && one !== other))
    : copied
}

/** The two places change hands. */
export const moved = <T extends InPlace>(copied: readonly T[], from: OwnSlot, to: OwnSlot): T[] =>
  copied.map((one) =>
    one.slot === from ? { ...one, slot: to } : one.slot === to ? { ...one, slot: from } : one
  )
