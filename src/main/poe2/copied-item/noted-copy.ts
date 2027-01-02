import type { CopiedItemCard } from '../../../shared/poe2/copied-item'

type Known = Pick<CopiedItemCard, 'price' | 'worth' | 'hasOddLines'>

/** What the card knows by now of a copy of the list: its value and its lines. Null when it is the same. */
export function notedOf(copy: Known, card: CopiedItemCard): Known | null {
  const worth = card.worth?.is === 'range' ? card.worth : copy.worth
  const price = card.price ?? copy.price
  const hasOddLines = card.hasOddLines ?? copy.hasOddLines
  return worth === copy.worth && price === copy.price && hasOddLines === copy.hasOddLines
    ? null
    : { worth, price, ...(hasOddLines && { hasOddLines }) }
}
