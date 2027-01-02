import type { CopiedItemCard, CopiedKept } from '../../../shared/poe2/copied-item'
import { NOTHING } from './copied-result'

/** The card of an item just kept: of what was thought of it, only whose it is stays. */
export function keptCard(
  card: CopiedItemCard,
  kept: Extract<CopiedKept, { is: 'kept' }>
): CopiedItemCard {
  const { teach: _known, soon: _soon, among: _tried, serves: _served, ...rest } = card
  const place = { slot: kept.slot, out: null, skill: null }
  const of = card.result?.of ?? null
  return {
    ...rest,
    kept,
    result: { ...NOTHING, of, answer: 'same', why: null, place, against: 'mine' }
  }
}
