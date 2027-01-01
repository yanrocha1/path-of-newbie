import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import { linesInItsWords } from '../../../shared/poe2/copied-item/item-wording'
import { asChosen, type AdjustLine } from '../../../shared/poe2/trade'
import type { TradeValueDesk } from '../trade-value'

/** The lines of the item, marked by what its value came from: the person's last choice, or the app's. */
export async function linesToAdjust(
  { text, missed, wording, worth, adjusted }: CopiedItemCard,
  values: Pick<TradeValueDesk, 'linesOf'>
): Promise<readonly AdjustLine[] | null> {
  const lines = await values.linesOf(
    text,
    missed,
    worth && 'search' in worth ? worth.search : undefined
  )
  if (!lines) {
    return null
  }
  const chose = adjusted?.found?.chose
  return (chose ? asChosen(lines, chose) : lines).map((line) => ({
    ...line,
    says: linesInItsWords(line.says, wording)
  }))
}

/** Beside the whole search, there is only the app's own value: nothing else there says which lines were chosen. */
export function asTheAppSaysIt(card: CopiedItemCard | null): CopiedItemCard | null {
  if (!card?.adjusted && card?.forSale === undefined) {
    return card
  }
  const { adjusted: _mine, forSale: _list, ...rest } = card
  return rest
}
