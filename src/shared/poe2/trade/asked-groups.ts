import { MATTERS, type LikePart } from './likeness'
import type { TradeStatFilter, TradeStatGroup } from './trade-link'

/** How much of each number is asked for. `usual` goes with every copy, and `wider` after it when too few
 *  came. `tighter` is for those as good or better, and `looser` only for when the person asks for more.
 *  `shown` is the damage and the defences: near their top a little less of them costs far less. */
export const LEAST = {
  usual: { shown: 0.96, mod: 0.85 },
  wider: { shown: 0.85, mod: 0.8 },
  looser: { shown: 0.8, mod: 0.75 },
  tighter: { shown: 0.99, mod: 1 }
} as const
/** Of the others, when one of its mods came at its best: that one makes the price, and these only have to be
 *  there. */
export const BESIDE_BEST = { usual: 0.75, wider: 0.7 } as const
export type SearchStep = keyof typeof LEAST

/** As many as a piece can have. */
export const MOST_MODS = 6
/** When too few came, only the best so many stay. */
const MOST_WHEN_WIDER = 4
/** With all of those, one of the last two may be missing; the best two never. */
const NEVER_MISSING = 2
/** Beside the one before it, less than this adds nothing to the price: it would only take the place of a
 *  mod that does. */
const WORTH_BESIDE = 0.5

export type Asked = {
  readonly worth: number
  readonly filters: readonly TradeStatFilter[]
  /** At its best or close to it, which is what makes the price: it is asked for whole, and never let go
   *  while another one can be. */
  readonly isTop?: boolean
  /** Never let go while another one can be. */
  readonly isSpecial?: boolean
  /** Never asked for beside one that pays. */
  readonly weak?: LikePart['weak']
  /** Nobody pays for it. */
  readonly isIdle?: boolean
  /** It multiplies all that the map gives, so two of these pay together. */
  readonly isOfAll?: boolean
  /** The same line, to compare with what others sell. */
  readonly like?: LikePart
}

/** One of these. A line may have two names on the site, so what must be there goes in a group of its own. */
export const oneOf = (asked: readonly Asked[]): TradeStatGroup => ({
  type: 'count',
  value: { min: 1 },
  filters: asked.flatMap(({ filters }) => filters)
})
export const allOf = (asked: readonly Asked[]): TradeStatGroup[] => asked.map((one) => oneOf([one]))

/** All of them, but for one of the last two. */
function allInSome(asked: readonly Asked[]): TradeStatGroup[] {
  const [last, before] = [asked.at(-1)!, asked.at(-2)!]
  if (last.worth < before.worth * WORTH_BESIDE) {
    return allOf(asked.slice(0, -1))
  }
  const lastTwo = asked.slice(NEVER_MISSING)
  return [
    ...allOf(asked.slice(0, NEVER_MISSING)),
    ...(lastTwo.some(({ isTop }) => isTop)
      ? allOf(lastTwo.filter(({ isTop }) => isTop))
      : [oneOf(lastTwo)])
  ]
}

/** Without the weakest of them, and one at its best only when there is no other. The best of a poor kind
 *  of life makes no price, so it never stays in the place of what does. */
export function withoutWeakest(asked: readonly Asked[]): readonly Asked[] {
  const most = Math.max(...asked.map(({ worth }) => worth))
  const at = asked.findLastIndex(
    ({ isTop, isSpecial, worth }) => !isSpecial && (!isTop || worth < most * MATTERS)
  )
  // The strongest comes first, and stays.
  return asked.toSpliced(at < 1 ? asked.length - 1 : at, 1)
}
const FEWEST_KEPT = 2
const theBest = (asked: readonly Asked[]): readonly Asked[] => {
  const left = withoutWeakest(asked)
  return left.length > FEWEST_KEPT ? theBest(left) : left
}

/** What stays of a thing made of what goes together: its strongest line, or the two that multiply each other
 *  when together they weigh more. */
function theCore(asked: readonly Asked[], fewest: number): readonly Asked[] {
  const both = asked.filter(({ isOfAll }) => isOfAll).slice(0, 2)
  const weight = both.reduce((sum, { worth }) => sum + worth, 0)
  return both.length === 2 && both.length < asked.length && weight > asked[0]!.worth
    ? both
    : asked.slice(0, fewest)
}

export const bestOf = (all: readonly Asked[], most: number, least: number): readonly Asked[] =>
  all
    .filter(({ worth }) => worth >= least)
    .toSorted((a, b) => b.worth - a.worth)
    .slice(0, most)

/** Those of one step: with fewer results to come, the weakest are let go; with too many, none is. */
export function stepOf(
  asked: readonly Asked[],
  step: SearchStep,
  {
    hasMore,
    isOfOne = false,
    coreOf = 1
  }: {
    /** Something else is asked for, so all of these may go. */
    readonly hasMore: boolean
    /** Made of what goes together: when too few came, only its core stays. */
    readonly isOfOne?: boolean
    readonly coreOf?: number
  }
): TradeStatGroup[] {
  switch (step) {
    case 'usual':
    case 'tighter':
      return allOf(asked)
    case 'wider': {
      const best = asked.slice(0, MOST_WHEN_WIDER)
      // Of two lines both make the price, and so do those at their best: a little less of each is asked for,
      // and none is let go.
      const tops = best.filter(({ isTop }) => isTop).length
      if (best.length === 2 || tops >= (isOfOne ? 1 : 2)) {
        return allOf(best)
      }
      return isOfOne
        ? allOf(theCore(asked, coreOf))
        : best.length === MOST_WHEN_WIDER
          ? allInSome(best)
          : allOf(best.length > 1 ? withoutWeakest(best) : best)
    }
    case 'looser':
      return allOf(asked.length > 1 || hasMore ? theBest(asked) : asked)
  }
}
