import type {
  CopiedAbout,
  CopiedCloser,
  CopiedHead,
  CopiedItemCard
} from '../../../shared/poe2/copied-item'
import { inItsWords } from '../../../shared/poe2/copied-item/item-wording'
import { isBoundItem, isExchanged, isForTrade } from '../../../shared/poe2/copied-item/item-types'
import type { ItemPrice } from '../../../shared/poe2/prices'
import { isSearched, type Checkable, type CopiedWorth } from '../../../shared/poe2/trade'

/** What an item is worth on the trade site: told at once, and again when the site answers. `missed`: its
 *  lines that were not understood. */
export type WorthOf = (
  text: string,
  signal: AbortSignal,
  tell: (worth: CopiedWorth) => void,
  missed?: readonly string[]
) => Promise<void>

/** One more look at what it is worth: `TradeValueDesk.closer`. */
export type CloserOf = (
  text: string,
  first: Checkable,
  signal: AbortSignal,
  missed?: readonly string[]
) => Promise<Checkable | CopiedCloser | null>

/** Goes with the copy, not with the build: another build changes nothing in what others ask for it. */
export function askingWorth(desk: {
  readonly of: WorthOf | undefined
  readonly closer: CloserOf | undefined
  readonly card: () => CopiedItemCard | null
  readonly show: (card: CopiedItemCard) => void
}) {
  let asking: AbortController | null = null
  const stop = (): void => {
    asking?.abort()
    asking = null
  }
  return {
    stop,
    /** The card on the screen was copied before the site could be asked. */
    askHeld(id: string, asksWorth: CopiedItemCard['asksWorth']): void {
      const card = desk.card()
      if (asksWorth && card?.id === id && !card.asksWorth && !card.worth) {
        const now = { ...card, asksWorth }
        desk.show(now)
        this.ask(now)
      }
    },
    /** It never holds the rest: the card is already on the screen. */
    ask({ id, text, missed }: CopiedItemCard): void {
      stop()
      const { signal } = (asking = new AbortController())
      desk
        .of?.(
          text,
          signal,
          (worth) => {
            const card = desk.card()
            if (!signal.aborted && card?.id === id) {
              desk.show({ ...card, worth: inItsWords(worth, card.wording) })
            }
          },
          missed
        )
        .catch((error: unknown) => console.error('[poe2] the item has no value', error))
        .then(() => {
          const card = desk.card()
          // Without a word of it, the card would go on as if the value were on its way.
          if (!signal.aborted && card?.id === id && card.asksWorth && !card.worth) {
            const { asksWorth: _over, ...rest } = card
            desk.show(card.about ? rest : { ...card, worth: { is: 'unasked' } })
          }
        })
    },
    /** Only when the person presses it, and one at a time. */
    async check(id: string): Promise<void> {
      const card = desk.card()
      const worth = card?.worth
      const isBusy = card?.closer?.is === 'looking'
      if (
        !desk.closer ||
        card?.id !== id ||
        isBusy ||
        (worth?.is !== 'range' && worth?.is !== 'none') ||
        !worth.canCheck
      ) {
        return
      }
      stop()
      const { signal } = (asking = new AbortController())
      desk.show({ ...card, closer: { is: 'looking' } })
      const found = await desk
        .closer(card.text, worth, signal, card.missed)
        .catch((error: unknown) => {
          console.error('[poe2] the value was not looked at again', error)
          return { is: 'failed' } as const
        })
      const now = desk.card()
      if (now?.id !== id || signal.aborted) {
        return
      }
      const { closer: _done, ...rest } = now
      desk.show(
        found?.is === 'range' || found?.is === 'none'
          ? { ...rest, worth: inItsWords(found, now.wording) }
          : { ...rest, ...(found && { closer: found }) }
      )
    },
    forget(): void {
      stop()
      const card = desk.card()
      if (card?.worth || card?.asksWorth) {
        const { worth: _gone, asksWorth: _no, closer: _none, ...rest } = card
        desk.show(rest)
      }
    }
  }
}

/** What is known at once: the price in the app's own file, and whether the site will be asked. */
export function priceAtHand(
  from: {
    readonly priceOf?: (name: string, base: string) => ItemPrice | null
    readonly priceOfStack?: (text: string) => ItemPrice | null
    readonly asksWorth?: () => boolean
  },
  text: string,
  head: CopiedHead,
  isFromGame: boolean,
  /** Of what nobody wears. */
  about?: CopiedAbout,
  isUnnamed = false
): Pick<CopiedItemCard, 'price' | 'asksWorth' | 'worth'> {
  if (isBoundItem(text)) {
    // Of what nobody wears, the card says it by itself.
    return about ? {} : { worth: { is: 'bound' } }
  }
  const { name, base, rarity } = head
  const listed =
    rarity === 'unique' ? name && base && from.priceOf?.(name, base) : from.priceOfStack?.(text)
  // Of what is not worn, the card says by itself that the value is not known.
  const price = about && listed && listed.is !== 'price' ? null : listed
  // What has its price in the file is never looked for on the site, nor what nobody can buy.
  const isAsked =
    isFromGame &&
    (!price || rarity === 'unique') &&
    (!about || isForTrade(about.type, text)) &&
    from.asksWorth?.()
  return {
    ...(price && { price }),
    ...(isAsked &&
      (!about || isSearched(text, head, isUnnamed)
        ? { asksWorth: true }
        : { worth: { is: about && isExchanged(about.type, text) ? 'exchange' : 'unasked' } }))
  }
}
