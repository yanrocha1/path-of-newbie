import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import { linesInItsWords } from '../../../shared/poe2/copied-item/item-wording'
import type { AdjustLine } from '../../../shared/poe2/trade'
import type { TradeValueDesk } from '../trade-value'

/** The lines of the item, marked by what its value came from: the person's last choice, or the app's. */
export async function linesToAdjust(
  { text, missed, wording, worth, adjusted }: CopiedItemCard,
  values: Pick<TradeValueDesk, 'linesOf'>
): Promise<readonly AdjustLine[] | null> {
  const searched = worth && 'search' in worth ? worth.search : undefined
  const lines = await values.linesOf(text, missed, adjusted?.found?.worth.search ?? searched)
  return lines && lines.map((line) => ({ ...line, says: linesInItsWords(line.says, wording) }))
}

/** Over the game there is only the app's own value: nothing there says which lines were chosen. */
export function asTheAppSaysIt(card: CopiedItemCard | null): CopiedItemCard | null {
  if (!card?.adjusted) {
    return card
  }
  const { adjusted: _mine, ...rest } = card
  return rest
}
