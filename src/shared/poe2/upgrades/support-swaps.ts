import type {
  Poe2MeasuredChange,
  Poe2SupportOption,
  Poe2SupportValues,
  Poe2WornSupport
} from '../engine/upgrade-values'
import type { SearchGoal } from '../trade/item-search'
import { losesNothing, worthOf } from './gain'

const WORTH_SWAPPING = 0.01

export type SupportSwap = Poe2MeasuredChange & {
  readonly support: Poe2SupportOption
  readonly index: number
  /** The support that comes out; null when it goes into one more socket. */
  readonly replaces: Poe2WornSupport | null
}

export type SupportSwapOptions = {
  readonly goal: SearchGoal
  /** Lineage supports are rare and expensive, so they come only when asked. */
  readonly lineage?: boolean
}

/** The best use of each support, best first. A support whose effect PoB2 cannot see is never taken
 *  out, and one with a line it ignores is never offered, since that line may be the catch. */
export function bestSupportSwaps(
  values: Poe2SupportValues,
  { goal, lineage = false }: SupportSwapOptions
): readonly SupportSwap[] {
  const worn = new Map(values.worn.map((support) => [support.index, support]))
  const worth = (swap: SupportSwap): number => worthOf(swap.gain, goal, values.minion)
  return values.supports
    .filter((support) => support.fullyRead && (lineage || !support.lineage))
    .flatMap((support) => {
      const swaps = support.swaps
        .map((swap): SupportSwap => ({ ...swap, support, replaces: worn.get(swap.index) ?? null }))
        .filter((swap) => swap.replaces === null || swap.replaces.seen)
        .filter((swap) => losesNothing(swap) && worth(swap) >= WORTH_SWAPPING)
      // A socket that may not be open comes after a sure swap, so both are kept.
      const sure = swaps.filter((swap) => swap.replaces).toSorted((a, b) => worth(b) - worth(a))
      return [...sure.slice(0, 1), ...swaps.filter((swap) => !swap.replaces)]
    })
    .toSorted((a, b) => worth(b) - worth(a))
}
