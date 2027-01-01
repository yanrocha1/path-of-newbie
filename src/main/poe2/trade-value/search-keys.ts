import { isUnidentified } from '../../../shared/poe2/copied-item/item-text'
import { isBoundItem, isExchanged, typeOfItem } from '../../../shared/poe2/copied-item/item-types'
import { closerSearch, type TradeQuery, type ValueSearch } from '../../../shared/poe2/trade'
import type { TradeTurns } from './trade-turns'

export const KEEP_ITEM_MS = 10 * 60_000
export const AFTER_FAILURE_MS = 60_000
/** After no answer: when the same may be asked again, never sooner than the limits of the site allow. */
export const triedAgainAt = ({ now, freeAt }: Pick<TradeTurns, 'now' | 'freeAt'>): number =>
  Math.max(now() + AFTER_FAILURE_MS, freeAt('search'))
export const KEEP_BASE_MS = 30 * 60_000
export const keepMs = ({ byBase }: ValueSearch): number => (byBase ? KEEP_BASE_MS : KEEP_ITEM_MS)

/** With what the item gives: two that are searched alike may be worth more or less than the same ads. */
export const keyOf = (of: ValueSearch): string => {
  const { query, blind, like, isUnread, ofBase, isPartial, unsaid, apart, shield } = of
  return JSON.stringify([query, blind, like, isUnread, ofBase, isPartial, unsaid, apart, shield])
}
export const isSame = (one: TradeQuery, other: TradeQuery): boolean =>
  JSON.stringify(one) === JSON.stringify(other)
/** The name of it alone, for the ones the site turned out not to know. */
export const nameOf = ({ query: { name, type, filters } }: ValueSearch): string =>
  JSON.stringify([name, type, filters.type_filters.filters.category])

export function whyNoSearch(text: string): 'bound' | 'identify' | 'exchange' | 'unasked' {
  const type = typeOfItem(text)
  return isBoundItem(text)
    ? 'bound'
    : type && isExchanged(type, text)
      ? 'exchange'
      : isUnidentified(text)
        ? 'identify'
        : 'unasked'
}

/** The same item by another search, that goes no further. */
export const closerOne = (
  of: ValueSearch,
  { how, query }: { readonly how: 'looser' | 'tighter'; readonly query: TradeQuery }
): ValueSearch => ({
  ...of,
  query,
  closer: undefined,
  wider: undefined,
  rare: undefined,
  anyWand: undefined,
  shield: undefined,
  closest: undefined,
  ...(how === 'looser' &&
    of.closer?.isLooserOfBase && {
      byBase: true,
      isOwn: false,
      like: undefined,
      ofBase: true,
      isPartial: undefined
    })
})

export const canCheck = (of: ValueSearch, total: number): { canCheck?: true } =>
  closerSearch(of, total) ? { canCheck: true } : {}
