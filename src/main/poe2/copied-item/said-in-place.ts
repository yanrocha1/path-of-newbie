import type { CopiedItemCard, CopiedKept } from '../../../shared/poe2/copied-item'
import type { Righted } from '../live/worn-places'

type Kept = Extract<CopiedKept, { is: 'kept' }>

function withoutEqual({ equal: _before, ...kept }: Kept): Omit<Kept, 'equal'> {
  return kept
}

/** The card of the item the person just said to be in another place. Null when it says nothing of it. */
export function saidInPlace(card: CopiedItemCard, { text, where }: Righted): CopiedItemCard | null {
  const { kept, result } = card
  return card.text === text && result?.answer === 'same'
    ? {
        ...card,
        ...(kept?.is === 'kept' && { kept: { ...withoutEqual(kept), ...where } }),
        result: { ...result, place: { slot: where.slot, out: null, skill: null } }
      }
    : null
}

/** Whether what the card says of where it is worn still holds: of two equal ones, one may be off. */
export function isWornStill({ text, kept }: CopiedItemCard, texts: readonly string[]): boolean {
  const said = kept?.is === 'kept' ? 1 + (kept.equal?.length ?? 0) : 1
  return texts.filter((one) => one === text).length >= said
}
