import { MATTERS, type LikePart } from './likeness'
import type { TradeStatFilter, TradeStatGroup } from './trade-link'

/** How much of each number is asked for. `usual` goes with every copy; the other two only when the person
 *  asks for a closer look: `looser` when nothing came, and `tighter` for those as good or better. */
export const LEAST = {
  usual: { damage: 0.9, mod: 0.85 },
  looser: { damage: 0.8, mod: 0.75 },
  tighter: { damage: 0.99, mod: 1 }
} as const
/** Of the others, when one of its mods came at its best: that one makes the price, and these only have to be
 *  there. */
export const BESIDE_BEST = 0.75
export type SearchStep = keyof typeof LEAST

export const MOST_MODS = 4
/** With all of them, one of the last two may be missing; the best two never. */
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
  /** The same line, to compare with what others sell. */
  readonly like?: LikePart
}

/** One of these. A line may have two names on the site, so what must be there goes in a group of its own. */
const oneOf = (asked: readonly Asked[]): TradeStatGroup => ({
  type: 'count',
  value: { min: 1 },
  filters: asked.flatMap(({ filters }) => filters)
})
export const allOf = (asked: readonly Asked[]): TradeStatGroup[] => asked.map((one) => oneOf([one]))

/** All of them, but for one of the last two when there are many. */
export function allInSome(asked: readonly Asked[]): TradeStatGroup[] {
  if (asked.length < MOST_MODS) {
    return allOf(asked)
  }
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
  const at = asked.findLastIndex(({ isTop, worth }) => !isTop || worth < most * MATTERS)
  return asked.toSpliced(at === -1 ? asked.length - 1 : at, 1)
}

export const bestOf = (all: readonly Asked[], most: number, least: number): readonly Asked[] =>
  all
    .filter(({ worth }) => worth >= least)
    .toSorted((a, b) => b.worth - a.worth)
    .slice(0, most)

/** Those of one step: with fewer results to come, the weakest is let go; with too many, none is. */
export function stepOf(
  asked: readonly Asked[],
  step: SearchStep,
  hasMore: boolean
): TradeStatGroup[] {
  switch (step) {
    case 'usual':
      return allInSome(asked)
    case 'looser':
      return allOf(asked.length > 1 || hasMore ? withoutWeakest(asked) : asked)
    case 'tighter':
      return allOf(asked)
  }
}
