import type { CopiedKind } from '../../../../shared/poe2/copied-item'
import { canHoldTogether, usualPlaces, type OwnSlot } from '../../../../shared/poe2/live'

/** The game copies the same words for either set of weapons: only the person knows which it is. */
const OTHER_SET: Partial<Record<OwnSlot, OwnSlot>> = {
  'Weapon 1': 'Weapon 1 Swap',
  'Weapon 2': 'Weapon 2 Swap',
  'Weapon 1 Swap': 'Weapon 1',
  'Weapon 2 Swap': 'Weapon 2'
}
const HANDS: readonly (readonly [OwnSlot, OwnSlot])[] = [
  ['Weapon 1', 'Weapon 2'],
  ['Weapon 1 Swap', 'Weapon 2 Swap']
]

type InPlace = { readonly slot: OwnSlot; readonly kind: CopiedKind | null }

/** Where else the piece in this place may go. What was copied for that place has to fit in this one. */
export function movesOf(copied: readonly InPlace[], from: OwnSlot): readonly OwnSlot[] {
  const piece = copied.find(({ slot }) => slot === from)
  const otherSet = OTHER_SET[from]
  const isSecond = from.endsWith('Swap')
  const near = usualPlaces(piece?.kind ?? null).filter((place) => {
    const there = copied.find(({ slot }) => slot === place)
    return !isSecond && place !== from && (!there || usualPlaces(there.kind).includes(from))
  })
  return piece && otherSet ? [...near, otherSet] : near
}

/** The piece copied last stays, and what cannot be held with it leaves the other hand, as in the game. */
export function heldTogether<T extends InPlace>(copied: readonly T[]): readonly T[] {
  const last = copied.at(-1)
  return HANDS.reduce((left, hands) => {
    const [main, other] = hands.map((hand) => left.find(({ slot }) => slot === hand))
    return main && other && !canHoldTogether(main.kind, other.kind)
      ? left.filter((one) => one === last || (one !== main && one !== other))
      : left
  }, copied)
}

/** The two places change hands. */
export const moved = <T extends InPlace>(copied: readonly T[], from: OwnSlot, to: OwnSlot): T[] =>
  copied.map((one) =>
    one.slot === from ? { ...one, slot: to } : one.slot === to ? { ...one, slot: from } : one
  )
