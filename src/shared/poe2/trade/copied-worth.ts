import type { InCoin } from '../prices/coins'
import type { WorthOf } from './base-worth'
import type { ListedRange } from './listed-range'
import type { NotCompared } from './not-compared'
import type { TradeQuery } from './trade-link'

/** What a closer look did, and what it changed. `looser`: with none for sale, the weakest of its mods was
 *  let go. `tighter`: only those as good as the item or better were asked for. */
export const CHECKS = ['looser', 'tighter'] as const
export const CHECK_CHANGES = [
  'found',
  /** Only its base. */
  'base',
  'surer',
  'less-sure',
  'higher',
  'lower',
  'same',
  'nothing'
] as const
export type Checked = {
  readonly how: (typeof CHECKS)[number]
  readonly change: (typeof CHECK_CHANGES)[number]
}

/** What pieces with about the same number asked before, while the site says nothing of this one. */
export type Guess = InCoin & { readonly middle: number }

/** `lost`: the connection dropped, or the site is down. `bad-search`: the site does not take this search,
 *  and as it is it never goes again. `try-without`: the same, and the next copy goes without what it did not
 *  take. */
export type WhyFailed = 'lost' | 'bad-search' | 'try-without'

/** What the official trade site says of the copied item. Any window may show it: `sayWorth`, in the
 *  window's code, has its words. It is what people ask for others like it, never what one was sold for. */
export type CopiedWorth =
  /** The game keeps back what it has, so there is nothing to look for. */
  | { readonly is: 'identify' }
  /** The app knows no search for one like it. */
  | { readonly is: 'unasked' }
  /** It comes in piles, which are not sold by ads, and the file of the day has no price for it. */
  | { readonly is: 'exchange' }
  /** Of the character or of the account: nobody can buy it. */
  | { readonly is: 'bound' }
  | {
      readonly is:
        | 'looking'
        /** Others like it are for sale, and none with a price that can be compared. */
        | 'no-price'
        /** The site no longer knows the league of this version of the app. */
        | 'league'
      readonly search: TradeQuery
      readonly guess?: Guess
    }
  | {
      /** Its turn comes, and then the site is asked without another copy. */
      readonly is: 'queued'
      /** When, in ms, once it is known. */
      readonly until?: number
      readonly search: TradeQuery
      readonly guess?: Guess
    }
  | {
      /** The site did not answer, or not with what is expected. */
      readonly is: 'failed'
      readonly why?: WhyFailed
      /** Before it the app does not ask for the same item again. In ms. */
      readonly until?: number
      readonly search: TradeQuery
      readonly guess?: Guess
    }
  | {
      /** Others are for sale, and what they ask says nothing of this one: they do not have what makes it, or
       *  no two of them agree. */
      readonly is: 'unsure'
      readonly search: TradeQuery
      readonly lacks: readonly NotCompared[]
    }
  | ({
      /** Nothing like it for sale. */
      readonly is: 'none'
      readonly search: TradeQuery
    } & CloserLook)
  | {
      /** `wait`: the site allows no more for a while. `stopped`: it refused, and the app asks nothing for
       *  hours. */
      readonly is: 'wait' | 'stopped'
      /** In ms. */
      readonly until: number
      readonly search: TradeQuery
      readonly guess?: Guess
    }
  | ({
      readonly is: 'range'
      /** How many are for sale. */
      readonly total: number
      readonly at: number
      readonly league: string
      readonly search: TradeQuery
    } & ListedRange &
      WorthOf &
      CloserLook)

type CloserLook = {
  /** Once more may be asked of the site, and only when the person presses it. */
  readonly canCheck?: true
  readonly checked?: Checked
}
