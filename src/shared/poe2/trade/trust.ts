/** How far to trust a value. It is always what people ask, never what one was sold for. */
export const TRUSTS = ['high', 'medium', 'low'] as const
export type Trust = (typeof TRUSTS)[number]

/** The one thing that says most of it. */
export const TRUST_REASONS = [
  /** A mod of the item has no name to be asked by, so it may be worth more. */
  'unknown-mod',
  'few-sellers',
  /** The cheapest are asked for in a coin few people use: it is how a price is made up. */
  'odd-coin',
  /** The app cannot tell what one of their coins is worth. */
  'no-rate',
  'spread',
  /** They have been there for days at that price, so what sells is below it. */
  'old-ads',
  'old-rates',
  /** Something it has cannot be asked for, nor told in the others: it may be worth more. */
  'set-apart',
  /** Somebody asks far less: bait, a mistake or a bargain, and nobody can tell which. */
  'one-below',
  /** Two of them are never alike, and few people buy at that price. */
  'dear-rare',
  'few-alike',
  /** Pieces with about the same number ask far more or far less than these. */
  'curve-apart',
  /** Its defence is high for such a piece, and those found ask too little for that. */
  'near-best',
  /** All that came are worse than the item, so it is worth that much at least. */
  'only-worse',
  /** The second search, which may raise it, did not come. */
  'one-search',
  /** They agree at the start, and the ones after it ask more. */
  'some-spread',
  /** Nothing like it came until one of its mods was let go. */
  'without-one',
  'many-near',
  /** Kept by a version that did not say. */
  'older-app'
] as const
export type TrustReason = (typeof TRUST_REASONS)[number]

export type Trusted = { readonly trust: Trust; readonly why: TrustReason }

export type Seen = {
  /** Different people, among the ads that were compared. */
  readonly sellers: number
  /** Of those, how many ask nearly the same from the first that counts. */
  readonly near: number
  /** How many are cheaper than the first that counts. */
  readonly below: number
  /** The first that counts asks far less than the next one. */
  readonly isFirstAlone: boolean
  /** No more than two ask about that much, and all the others far more. */
  readonly isTwo: boolean
  /** Those that ask nearly the same go this far, from the least to the most. */
  readonly width: number
  /** All that was read goes this far, from the first that counts to the last. */
  readonly reach: number
  /** Half of what was read from there asks at least this many times the first that counts. */
  readonly middle: number
  /** For sale in all. */
  readonly total: number
  /** The part of those near that has been there for days. */
  readonly old: number
  readonly isOdd: boolean
  readonly isPartial: boolean
  readonly isBlind: boolean
  readonly hasOldRates: boolean
  /** With mods of its own: no other is just like it. */
  readonly isOwn: boolean
  /** With mods of its own, and one divine or more. */
  readonly isDearRare: boolean
}

export const FEWEST_SELLERS = 3
const ENOUGH_NEAR = 5
export const ENOUGH_ALIKE = 30
const FEWEST_OF_ITS_OWN = 10
/** Measured: with fewer for sale, or with the last of them asking more, the first says little. */
export const ENOUGH_FOR_GOOD = 100
const ALL_NEAR = 1.2
const MOST_BELOW = 2
const FAR_APART = 2
const MOSTLY = 0.5
/** With half of them this far above, the cheapest may be bait, and too low a price is the worst error. */
const FAR_BELOW = 2

/** The exact rule, as `REGRAS.md` says it: the first line that holds is the answer. */
export function trustOf(seen: Seen): Trusted {
  const low = (why: TrustReason): Trusted => ({ trust: 'low', why })
  const medium = (why: TrustReason): Trusted => ({ trust: 'medium', why })
  if (seen.isBlind) {
    return low('unknown-mod')
  }
  if (seen.isOdd) {
    return low('odd-coin')
  }
  if (seen.sellers < FEWEST_SELLERS) {
    return low('few-sellers')
  }
  if (seen.isPartial) {
    return low('no-rate')
  }
  if (seen.isOwn && seen.total < FEWEST_OF_ITS_OWN) {
    return low('few-alike')
  }
  const isScarce = seen.total < ENOUGH_ALIKE
  const isPassedOver = seen.below > (seen.isOwn && isScarce ? 0 : MOST_BELOW)
  // As many far below as agree on the price: nobody can tell which of them is right.
  const isTied = seen.below > 1 && seen.below >= seen.near
  if (
    seen.near < 2 ||
    seen.width > FAR_APART ||
    isPassedOver ||
    isTied ||
    seen.isTwo ||
    seen.isFirstAlone ||
    seen.middle > FAR_BELOW
  ) {
    return low('spread')
  }
  if (seen.old > MOSTLY) {
    return low('old-ads')
  }
  if (seen.hasOldRates) {
    return medium('old-rates')
  }
  if (seen.isDearRare) {
    return medium('dear-rare')
  }
  if (isScarce && seen.below > 0) {
    return medium('one-below')
  }
  if (seen.near < ENOUGH_NEAR) {
    return medium('few-sellers')
  }
  if (seen.total < ENOUGH_FOR_GOOD) {
    return medium('few-alike')
  }
  if (seen.reach > ALL_NEAR) {
    return medium('some-spread')
  }
  return { trust: 'high', why: 'many-near' }
}

const FEW_FOR_SALE = 10
export type ReasonSaid = Exclude<TrustReason, 'without-one'> | 'under-many' | 'not-same'

/** The reason as it is told, to the player and to the AI: never at odds with how many are for sale, which
 *  is told beside it. */
export function reasonSaid(why: TrustReason, total: number): ReasonSaid {
  if (why === 'without-one') {
    return 'not-same'
  }
  return why !== 'few-alike' || total < FEW_FOR_SALE
    ? why
    : total < ENOUGH_FOR_GOOD
      ? 'under-many'
      : 'not-same'
}

/** So few that they can be counted; with more for sale, only few of them could be compared. */
export const areSellersCounted = (sellers: number, total: number): boolean =>
  sellers < FEWEST_SELLERS && total < FEW_FOR_SALE
