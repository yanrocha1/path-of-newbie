import type { ItemLines } from './copied-lines'

/** The site compares every item as if it had this much quality. */
const FULL_QUALITY = 20

const fairShare = ({ quality }: ItemLines): number =>
  (100 + Math.max(FULL_QUALITY, quality)) / (100 + quality)

/** The damage and the defences of an item as the site compares them. What its runes give stays in: it does
 *  in every other one for sale. */
export function onEqualFooting(item: ItemLines): {
  readonly physical: number
  readonly whole: number
  readonly defences: ItemLines['defences']
} {
  const { physicalPerSecond, damagePerSecond, defences } = item
  const physical = physicalPerSecond * fairShare(item)
  const others = Math.max(0, (damagePerSecond ?? 0) - physicalPerSecond)
  const fair = fairShare(item)
  return {
    physical,
    whole: physical + others,
    defences: { ar: defences.ar * fair, ev: defences.ev * fair, es: defences.es * fair }
  }
}
