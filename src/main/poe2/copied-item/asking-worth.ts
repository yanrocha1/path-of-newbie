import type {
  CopiedAbout,
  CopiedAdjusted,
  CopiedAdjusting,
  CopiedCloser,
  CopiedHead,
  CopiedItemCard,
  ForSale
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
  readonly forSaleOf?: ForSaleOf
  /** What the site writes, in the language of an item that was not copied in English. */
  readonly inItsLanguage?: InItsLanguage
}

export type InItsLanguage = (lines: readonly string[]) => Promise<readonly string[]>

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

/** What the search of its value found, without asking again: `TradeValueDesk.forSaleOf`. */
export type ForSaleOf = (
  text: string,
  worth: CopiedWorth | undefined,
  missed?: readonly string[]
) => Promise<ForSale | 'no-lines' | null>

const isOnItsWay = (card: CopiedItemCard): boolean =>
  (!card.worth && card.asksWorth === true) ||
  card.worth?.is === 'looking' ||
  card.worth?.is === 'queued' ||
  card.closer?.is === 'looking' ||
  card.adjusted?.now?.is === 'looking' ||
  card.adjusted?.now?.is === 'queued'

/** Goes with the copy, not with the build: another build changes nothing in what others ask for it. */
export function askingWorth(desk: {
  readonly of: WorthOf | undefined
  readonly closer: CloserOf | undefined
  readonly adjusted: AdjustedOf | undefined
  readonly forSale: ForSaleOf | undefined
  readonly inItsLanguage?: InItsLanguage | undefined
  readonly card: () => CopiedItemCard | null
  readonly show: (card: CopiedItemCard) => void
}) {
  let asking: AbortController | null = null
  /** Of the search the person made: the app's own value may still be getting better beside it. */
  let adjusting: AbortController | null = null
  /** The item whose whole search the person opened. */
  let seen: string | null = null
  const stopAdjusting = (): void => {
    adjusting?.abort()
    adjusting = null
  }
  const stop = (): void => {
    asking?.abort()
    asking = null
    stopAdjusting()
  }
  const inItsLanguage = async <Found extends ForSale>(
    found: Found,
    { wording }: CopiedItemCard
  ): Promise<Found> => {
    const translate = wording ? desk.inItsLanguage : undefined
    return translate
      ? {
          ...found,
          ads: await Promise.all(
            found.ads.map(async (ad) => ({ ...ad, more: await translate(ad.more) }))
          )
        }
      : found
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
              // What is for sale is of the search the value came from.
              const { forSale: _ofBefore, ...rest } = card
              desk.show({ ...rest, worth: inItsWords(worth, card.wording) })
              if (worth.is === 'range') {
                void this.list(id)
              }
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
          return this.list(id)
        })
        .catch((error: unknown) => console.error('[poe2] what is for sale was not shown', error))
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
      const { forSale: _ofBefore, ...anew } = rest
      desk.show(
        found?.is === 'range' || found?.is === 'none'
          ? { ...anew, worth: inItsWords(found, now.wording) }
          : { ...rest, ...(found && { closer: found }) }
      )
      await this.list(id)
    },
    /** The same, for a search the person made. The app's own value stays beside it. */
    async adjust(id: string, choice: unknown): Promise<void> {
      const card = desk.card()
      if (card?.id === id && !isOnItsWay(card)) {
        await this.look(card, choice)
      }
    },
    /** The person opened the whole search of it. */
    opened(id: string): void {
      seen = id
      void this.list(id)
    },
    /** For the whole search, once its value is known: what is for sale in the search it came from. */
    async list(id: string): Promise<void> {
      const one = desk.card()
      const isWanted = one?.whole === true || seen === id
      if (one?.id !== id || !isWanted || one.forSale !== undefined || (!one.worth && !one.price)) {
        return
      }
      if (isOnItsWay({ ...one, adjusted: undefined })) {
        return
      }
      const { text, worth, missed } = one
      const came = await desk.forSale?.(text, worth, missed).catch((error: unknown) => {
        console.error('[poe2] what is for sale was not found', error)
        return null
      })
      const forSale = came && came !== 'no-lines' ? await inItsLanguage(came, one) : null
      const card = desk.card()
      if (card?.id !== id || card.worth !== worth) {
        return
      }
      if (came === 'no-lines') {
        // The app knows no lines of it to choose from: it has the simple card.
        const { whole: _none, ...rest } = card
        desk.show(rest)
      } else {
        desk.show({ ...card, forSale })
      }
    },
    async look(card: CopiedItemCard, choice: unknown): Promise<void> {
      if (!desk.adjusted) {
        return
      }
      const { id } = card
      stopAdjusting()
      const { signal } = (adjusting = new AbortController())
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
        const found = await inItsLanguage(came, card)
        tell(() => ({ found: { ...found, worth } }))
      } else {
        say(came ?? { is: 'failed' })
      }
    },
    /** Nothing is asked: the app's own value never left the card. */
    dropAdjusted(id: string): void {
      const card = desk.card()
      if (card?.id === id && card.adjusted) {
        stopAdjusting()
        const { adjusted: _gone, ...rest } = card
        desk.show(rest)
      }
    },
    forget(): void {
      stop()
      const card = desk.card()
      if (card?.worth || card?.asksWorth || card?.adjusted) {
        const {
          worth: _gone,
          asksWorth: _no,
          closer: _none,
          adjusted: _mine,
          forSale: _list,
          ...rest
        } = card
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
