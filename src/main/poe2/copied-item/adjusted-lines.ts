import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import { linesInItsWords } from '../../../shared/poe2/copied-item/item-wording'
import { asChosen, everyLine, type AdjustLine } from '../../../shared/poe2/trade'
import type { TradeValueDesk } from '../trade-value'

/** The lines of the item, marked by what its value came from: the person's last choice, or the app's. The
 *  whole search begins with all of them. */
export async function linesToAdjust(
  { text, missed, wording, worth, adjusted }: CopiedItemCard,
  values: Pick<TradeValueDesk, 'linesOf'>,
  isWhole = false
): Promise<readonly AdjustLine[] | null> {
  const lines = await values.linesOf(
    text,
    missed,
    worth && 'search' in worth ? worth.search : undefined
  )
  if (!lines) {
    return null
  }
  const begin = isWhole ? everyLine(lines) : lines
  const chose = adjusted?.found?.chose
  return (chose ? asChosen(begin, chose) : begin).map((line) => ({
    ...line,
    says: linesInItsWords(line.says, wording)
  }))
}

/** Beside the whole search, there is only the app's own value: nothing else there says which lines were chosen. */
export function asTheAppSaysIt(card: CopiedItemCard | null): CopiedItemCard | null {
  if (!card?.adjusted) {
    return card
  }
  const { adjusted: _mine, ...rest } = card
  return rest
}
