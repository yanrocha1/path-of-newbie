import type {
  CopiedAbout,
  CopiedAdjusted,
  CopiedAdjusting,
  CopiedCloser,
  CopiedHead,
  CopiedItemCard
} from '../../../shared/poe2/copied-item'
import { inItsWords } from '../../../shared/poe2/copied-item/item-wording'
import { isBoundItem, isExchanged, isForTrade } from '../../../shared/poe2/copied-item/item-types'
import type { ItemPrice } from '../../../shared/poe2/prices'
import { isSearched, type Checkable, type CopiedWorth } from '../../../shared/poe2/trade'
import type { PricesComing } from '../prices/price-desk'

/** What an item is worth on the trade site: told at once, and again when the site answers. `missed`: its
 *  lines that were not understood. */
export type WorthOf = (
  text: string,
  signal: AbortSignal,
  tell: (worth: CopiedWorth) => void,
  missed?: readonly string[]
) => Promise<void>

/** What our own file says, and whether the site may be asked for the rest. */
export type PricesAtHand = {
  readonly priceOf?: (name: string, base: string) => ItemPrice | null
  /** Of what comes in piles, by its text in English. */
  readonly priceOfStack?: (text: string) => ItemPrice | null
  /** The file being read again for this copy. */
  readonly pricesComing?: () => PricesComing | null
  /** A unique with nothing that changes from one to the other. */
  readonly isFixed?: (text: string) => boolean
  /** Whether what any item is worth is looked for. */
  readonly asksWorth?: () => boolean
}

/** All that is asked of prices for a copy. */
export type WorthAtHand = PricesAtHand & {
  readonly worthOf?: WorthOf
  readonly closerOf?: CloserOf
  readonly adjustedOf?: AdjustedOf
}

/** One more look at what it is worth: `TradeValueDesk.closer`. */
export type CloserOf = (
  text: string,
  first: Checkable,
  signal: AbortSignal,
  missed?: readonly string[]
) => Promise<Checkable | CopiedCloser | null>

/** Again, with the lines the person chose: `TradeValueDesk.adjusted`. */
export type AdjustedOf = (
  text: string,
  choice: unknown,
  signal: AbortSignal,
  say: (now: CopiedAdjusting) => void,
  missed?: readonly string[]
) => Promise<NonNullable<CopiedAdjusted['found']> | CopiedAdjusting | null>

const isOnItsWay = (card: CopiedItemCard): boolean =>
  !card.worth ||
  card.worth.is === 'looking' ||
  card.worth.is === 'queued' ||
  card.closer?.is === 'looking' ||
  card.adjusted?.now?.is === 'looking' ||
  card.adjusted?.now?.is === 'queued'

/** Goes with the copy, not with the build: another build changes nothing in what others ask for it. */
export function askingWorth(desk: {
  readonly of: WorthOf | undefined
  readonly closer: CloserOf | undefined
  readonly adjusted: AdjustedOf | undefined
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
      if (
        !desk.closer ||
        card?.id !== id ||
        isOnItsWay(card) ||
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
    /** The same, for a search the person made. The app's own value stays beside it. */
    async adjust(id: string, choice: unknown): Promise<void> {
      const card = desk.card()
      if (!desk.adjusted || card?.id !== id || isOnItsWay(card)) {
        return
      }
      stop()
      const { signal } = (asking = new AbortController())
      const tell = (next: (before: CopiedAdjusted) => CopiedAdjusted): void => {
        const one = desk.card()
        if (one?.id === id && !signal.aborted) {
          desk.show({ ...one, adjusted: next(one.adjusted ?? {}) })
        }
      }
      const say = (now: CopiedAdjusting): void => tell((before) => ({ ...before, now }))
      say({ is: 'looking' })
      const came = await desk
        .adjusted(card.text, choice, signal, say, card.missed)
        .catch((error: unknown) => {
          console.error('[poe2] the search the person adjusted was not made', error)
          return { is: 'failed' } as const
        })
      if (came && 'worth' in came) {
        const worth = inItsWords(came.worth, card.wording)
        tell(() => ({ found: { ...came, worth } }))
      } else {
        say(came ?? { is: 'failed' })
      }
    },
    /** Nothing is asked: the app's own value never left the card. */
    dropAdjusted(id: string): void {
      const card = desk.card()
      if (card?.id === id && card.adjusted) {
        stop()
        const { adjusted: _gone, ...rest } = card
        desk.show(rest)
      }
    },
    forget(): void {
      stop()
      const card = desk.card()
      if (card?.worth || card?.asksWorth) {
        const { worth: _gone, asksWorth: _no, closer: _none, adjusted: _mine, ...rest } = card
        desk.show(rest)
      }
    }
  }
}

/** What is known at once: the price in the app's own file, and whether the site will be asked. */
export function priceAtHand(
  from: PricesAtHand,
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
    !(price && price.is === 'price' && from.isFixed?.(text)) &&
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
