import type { Paid } from '../../../shared/poe2/shopping/paid-for'
import type { BaseFacts, TradeStats, UniqueRolls } from '../../../shared/poe2/trade'
import type { KeptAdsDesk } from '../price-curve/kept-ads-desk'
import type { TradeTurnsOutside } from './trade-turns'

/** What the desk of values is given from the rest of the app. */
export type ValueOutside = TradeTurnsOutside & {
  readonly stats: () => Promise<TradeStats>
  /** What varies in each unique. */
  readonly uniques: () => Promise<UniqueRolls>
  /** What each base has before any mod. */
  readonly bases?: () => Promise<BaseFacts>
  /** What one of a currency is worth in exalted today. */
  readonly inExalted: (currency: string) => number | null
  /** What the person said they paid for it, as the shopping list keeps it. */
  readonly paid?: (text: string) => Promise<Paid | null>
  /** That is of another day. */
  readonly hasOldRates: () => boolean
  /** What the ads already read say of pieces with about the same number. */
  readonly curve?: Pick<KeptAdsDesk, 'first' | 'together' | 'keep' | 'erase'>
}
