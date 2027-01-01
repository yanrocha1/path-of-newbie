import type { InCoin } from '../prices/coins'
import type { PriceCurrency } from '../prices/price-file'
import type { AdLine } from '../trade-tools/trade-ad'
import type { AdValues } from './ad-values'
import type { Alike, Likeness } from './likeness'
import type { NotCompared } from './not-compared'
import type { TradeQuery } from './trade-link'
import type { Trusted } from './trust'

/** One thing for sale, as the site answers it, without anything that says who sells it. */
export type Listed = {
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** Bought at once, without meeting who sells. */
  readonly instant: boolean
  /** Only tells one person from another while the ads are counted; it never turns back into a name and
   *  goes nowhere else. Null when the site did not say. */
  readonly seller?: string | null
  /** In ms. */
  readonly listedAt?: number | null
  /** Absent when the site did not say. */
  readonly itemLevel?: number
  /** What it gives, to compare with the item. Absent when the site did not say. */
  readonly gives?: AdValues
  /** Its lines as the site writes them, to tell which ones the item does not have. */
  readonly lines?: readonly Pick<AdLine, 'text' | 'kind' | 'stat'>[]
  /** Which search found it, when more than one was made. */
  readonly from?: TradeQuery
}

/** In the main coin. */
export type ListedRange = InCoin &
  Trusted & {
    /** The same in the other coins, of those the app knows today's rate. */
    readonly also?: readonly InCoin[]
    /** How many different people it was read from. */
    readonly sellers: number
    /** What to list it for, to sell soon and with time, in the main coin. Absent when it is not to be
     *  trusted, and in what older versions kept. */
    readonly sale?: { readonly quick: number; readonly patient: number }
    /** Only from where it goes up is known: the item is worth at least this, and nobody knows how much more. Then the
     *  two ends are the same. */
    readonly atLeast?: true
    /** All of them have been there for days and nobody took them: it is worth no more than this. */
    readonly atMost?: true
    /** It was read from ones that are worse than the item. */
    readonly ofWorse?: true
    /** No two of them ask about the same, so not even where it goes up from is known. */
    readonly scattered?: true
    /** Tens like it or better cost next to nothing: whatever it is, it is not worth the time. */
    readonly glut?: true
    /** In how many of the item's lines most of those it was read from are like it. */
    readonly alike?: Alike
    /** What the item has and most of those do not, or nobody can tell. */
    readonly lacks?: readonly NotCompared[]
    /** What the ones most like it ask, dearer than those the price came from. */
    readonly closest?: {
      readonly low: number
      readonly high: number
      /** Only when it is another than the one of the value. */
      readonly currency?: PriceCurrency
    }
  }

/** What is known of the search the ads came from. */
export type AboutListed = {
  readonly total?: number
  readonly now?: number
  readonly isBlind?: boolean
  /** What the item shows was not all understood, so what is found is only the least it is worth. */
  readonly isUnread?: boolean
  readonly hasOldRates?: boolean
  /** With mods of its own. */
  readonly isOwn?: boolean
  readonly isUnique?: boolean
  /** What makes the price of the item, and what was asked of the site. */
  readonly like?: Likeness | undefined
  readonly query?: TradeQuery
  /** Its lines that were not asked for nor compared. */
  readonly unsaid?: readonly string[] | undefined
  /** What else sets it apart: then what is found is only the least it is worth. */
  readonly apart?: readonly NotCompared[] | undefined
}
