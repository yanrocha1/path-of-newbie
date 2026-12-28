import { savedSelection, type Poe2Build } from '../../../shared/poe2/build'
import {
  itemByItself,
  jewelByItself,
  levelAsked,
  type CopiedHead,
  type CopiedKind,
  type CopiedPlace,
  type CopiedResult
} from '../../../shared/poe2/copied-item'
import type { Poe2JudgedPlace, Poe2PieceAnswer } from '../../../shared/poe2/engine'
import {
  isJewelSlot,
  isOwnSlot,
  placeUnknown,
  type Held,
  type OwnPlace,
  type OwnSlot
} from '../../../shared/poe2/live'
import { unreadableText } from '../../../shared/poe2/upgrades'
import type { CopiedPiece } from '../engine/build-copied-piece'

/** What the person said they wear, for the item to be compared with. */
export type KeptPiece = {
  readonly slot: OwnPlace
  readonly name: string
  readonly kind: CopiedKind | null
}

export const placeOf = ({
  slot,
  out,
  outToo,
  emptyHand,
  otherSetSkill
}: Poe2JudgedPlace): CopiedPlace => ({
  slot,
  out,
  ...(outToo && { outToo }),
  ...(emptyHand && { emptyHand }),
  skill: otherSetSkill
})

/** Only pieces of the person are ever in those places. */
export const against = ({ out }: Poe2JudgedPlace): CopiedResult['against'] => (out ? 'mine' : null)

const MOST_SHOWN = 3

const otherHand = (slot: string): string =>
  slot.includes('1') ? slot.replace('1', '2') : slot.replace('2', '1')

/** The place it goes in and, when both hands change, the other one. */
export const placesCompared = ({
  slot,
  outToo,
  emptyHand
}: Pick<Poe2JudgedPlace, 'slot' | 'outToo' | 'emptyHand'>): readonly string[] =>
  outToo || emptyHand ? [slot, otherHand(slot)] : [slot]

/** The other hand, when what comes off there is of the build and not something the person said they wear. */
export function unsaidHand(
  place: Pick<Poe2JudgedPlace, 'slot' | 'outToo'>,
  kept: readonly KeptPiece[]
): OwnSlot | null {
  const other = otherHand(place.slot)
  return place.outToo && isOwnSlot(other) && !kept.some(({ slot }) => slot === other) ? other : null
}

const COMPARED: readonly Poe2PieceAnswer[] = [
  'better',
  'with-runes',
  'better-later',
  'trade-off',
  'not-better',
  'cannot-tell'
]

/** The person's piece where the item would go, when the engine does not know it: the item was then
 *  measured against an empty place, which says nothing. */
export function unknownWorn(
  { judged, numbers }: CopiedPiece,
  kept: readonly KeptPiece[]
): string | null {
  const [best] = judged.places
  const unknown = (best ? placesCompared(best) : []).find((place) =>
    numbers?.unknownPlaces?.includes(place)
  )
  return unknown && COMPARED.includes(judged.answer)
    ? (kept.find(({ slot }) => slot === unknown)?.name ?? null)
    : null
}

const heldBy = (kept: readonly KeptPiece[]): Held =>
  Object.fromEntries(kept.map(({ slot, kind }) => [slot, kind]))

/** Of these the app says something else, whatever the person wears. */
const NOT_COMPARED: readonly (CopiedKind | null)[] = [
  'lifeFlask',
  'manaFlask',
  'charm',
  'trap',
  'fishingRod',
  null
]

/** Where the item goes and nothing is known to be worn. Null when there is something to compare with
 *  in each place, or the item is not one to compare. */
export function unknownPlace(
  { text, head }: { readonly text: string; readonly head: CopiedHead },
  kept: readonly KeptPiece[]
): Pick<NonNullable<CopiedResult['alone']>, 'slot' | 'why'> | null {
  if (NOT_COMPARED.includes(head.kind) || unreadableText(text) !== null) {
    return null
  }
  if (head.kind === 'jewel') {
    // With one of theirs known, it was compared with what is in each socket.
    return kept.some(({ slot }) => isJewelSlot(slot)) ? null : { slot: null, why: 'jewel' }
  }
  return placeUnknown(head.kind, heldBy(kept))
}

/** What the item gives and how far it goes towards the build's piece, which is never called today's. */
export function aloneResult(
  text: string,
  where: Pick<NonNullable<CopiedResult['alone']>, 'slot' | 'why'> & {
    /** Where the item itself goes, when it is not the place nothing is known of. */
    readonly goes?: OwnSlot
  },
  has: {
    readonly build: Poe2Build | null
    readonly itemSetId: string | null
    readonly level: number | null
  }
): Pick<CopiedResult, 'answer' | 'alone' | 'place' | 'needs' | 'reasons'> {
  const { build, level } = has
  const setId = has.itemSetId ?? (build && savedSelection(build).itemSetId)
  const slots = build?.sets.items.find(({ id }) => id === setId)?.slots
  const goal = (where.slot && slots?.[where.goes ?? where.slot]) || null
  const asks = levelAsked(text)
  const needs: CopiedResult['needs'] =
    asks !== null && level !== null && asks > level ? [{ is: 'level', asks, has: level }] : []
  return {
    answer: 'alone',
    // They share the room of the card.
    ...(where.why === 'jewel'
      ? jewelByItself(text, MOST_SHOWN - needs.length)
      : itemByItself(text, where, goal)),
    place: where.slot && { slot: where.goes ?? where.slot, out: null, skill: null },
    needs
  }
}
