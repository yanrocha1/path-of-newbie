import type { CopiedItemCard } from '../../../shared/poe2/copied-item'
import type { PricesComing } from '../prices/price-desk'
import type { askingWorth } from './asking-worth'

/** The card is there at once. While our file is read again for this copy, only what it says of prices
 *  waits, and with it whether the trade site is asked: with the price in the file, it may not be. */
export function withPriceLater(
  /** The same card each time, with the prices of that moment. */
  fresh: () => CopiedItemCard,
  coming: PricesComing | null | undefined,
  isFromGame: boolean,
  desk: {
    readonly card: () => CopiedItemCard | null
    readonly show: (card: CopiedItemCard) => void
    readonly worth: Pick<ReturnType<typeof askingWorth>, 'ask' | 'begin' | 'stop'>
  },
  isUnsought = false
): {
  readonly next: CopiedItemCard
  /** Once the card is on the screen. */
  readonly later: () => void
} {
  const first = fresh()
  const ask = (card: CopiedItemCard): void => {
    if (card.whole) {
      desk.worth.begin(card, isUnsought)
    } else if (isFromGame && (!card.about || card.asksWorth)) {
      desk.worth.ask(card)
    } else {
      desk.worth.stop()
    }
  }
  // The file never has a price for what each one is different from the next.
  const mayBeListed = first.head.rarity === 'unique' || first.about !== undefined
  if (!coming || !mayBeListed || first.about?.bound) {
    return { next: first, later: () => ask(first) }
  }
  const { price: _old, asksWorth: _asks, worth: _said, ...next } = first
  // The whole search was asked for by the person: no price in the file changes that.
  const { whole } = first
  const now = (): CopiedItemCard | null => {
    const card = desk.card()
    return card?.id === first.id ? card : null
  }

  async function sayWhenRead({ soon, done }: PricesComing): Promise<void> {
    await soon
    const card = now()
    if (!card) {
      return
    }
    const { price, worth, ...read } = fresh()
    const asksWorth = !whole && (read.asksWorth || read.whole)
    // The person may have allowed the site meanwhile, and then its answer is on its way.
    const told = {
      ...card,
      ...(price && { price }),
      ...(asksWorth && { asksWorth: true as const }),
      ...(worth && !whole && !card.worth && { worth })
    }
    desk.show(told)
    if (!whole && !card.asksWorth) {
      ask(told)
    }
    await done
    const late = now()
    const { price: newer } = fresh()
    if (late && newer && JSON.stringify(newer) !== JSON.stringify(late.price)) {
      desk.show({ ...late, price: newer })
    }
  }
  return {
    next,
    later: () => {
      if (whole) {
        ask(first)
      } else {
        desk.worth.stop()
      }
      sayWhenRead(coming).catch((error: unknown) =>
        console.error('[poe2] the price was not said', error)
      )
    }
  }
}
