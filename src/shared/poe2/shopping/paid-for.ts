import { linesOfItem, type ItemLines } from '../trade/copied-lines'
import { readLine } from '../trade/trade-stats'
import type { ShoppingList } from './shopping-list'

/** What the person paid for an item. */
export type Paid = { readonly amount: number; readonly currency: string }

/** Its lines with a number, however each was made. The words of a unique's story are not in an ad. */
const numbersOf = ({ mods, implicits }: ItemLines): string =>
  JSON.stringify(
    [...mods, ...implicits]
      .map(readLine)
      .filter(({ numbers }) => numbers.length > 0)
      .map(({ shape, numbers }) => `${shape} ${numbers.join(' ')}`)
      .toSorted()
  )

/** The very same item, copied in the game and written as the ad had it. */
function isTheSame(copied: ItemLines, bought: ItemLines | null): boolean {
  const lines = numbersOf(copied)
  return (
    bought !== null &&
    lines !== '[]' &&
    copied.base === bought.base &&
    copied.rarity === bought.rarity &&
    copied.name === bought.name &&
    lines === numbersOf(bought)
  )
}

/** What the person paid for the item, when it is one they said they bought by a link of the AI. As the
 *  seller asked, unless they said another number. */
export function paidFor(
  list: Pick<ShoppingList, 'pieces' | 'currency'>,
  text: string
): Paid | null {
  const copied = linesOfItem(text)
  const bought =
    copied &&
    list.pieces.find(
      ({ status, offer }) =>
        status === 'bought' && offer !== null && isTheSame(copied, linesOfItem(offer.text))
    )
  if (!bought?.offer || bought.paid <= 0) {
    return null
  }
  const { paid, offer } = bought
  return paid === offer.cost
    ? { amount: offer.amount, currency: offer.currency }
    : { amount: paid, currency: list.currency }
}
