import type { Poe2MeasuredPlan, Poe2TreeModel } from '../../../shared/poe2/engine'

type Amounts = Readonly<Record<string, number>>

/** The sums end up exactly on the floor, where any rounding is a refusal. */
const CLOSE_MARGIN = 0.002
/** What a broken number takes from a tree that is still to be mended. */
const SHORT_COST = 1

/** How far above each floor the sums stay once they were read close by. */
export const closeMargins = ({ before, floors }: Poe2TreeModel): Amounts =>
  Object.fromEntries(
    Object.keys(floors)
      .filter((name) => name.startsWith('='))
      .map((name) => [name, CLOSE_MARGIN * Math.abs(before[name] ?? 0)])
  )

/** How much is still missing in a plan PoB2 refused, as a share of each number. */
export const shortBy = ({ short, lacks }: Poe2MeasuredPlan, before: Amounts): number =>
  Object.entries(short).reduce(
    (sum, [name, by]) => sum + (SHORT_COST * by) / Math.max(Math.abs(before[name] ?? 0), 0.1),
    // Ten points of an attribute weigh as much as a tenth of any other number.
    Object.values(lacks ?? {}).reduce((sum, by) => sum + by / 100, 0)
  )

/** The next margins after PoB2 refused some plans, by what the middle one was short of: one odd
 *  plan must not decide for the others. */
export function raiseMargins(margins: Amounts, refused: readonly Poe2MeasuredPlan[]): Amounts {
  const shorts = refused.map(({ short, lacks }) => ({
    ...short,
    ...Object.fromEntries(Object.entries(lacks ?? {}).map(([need, by]) => [`+${need}`, by]))
  }))
  const names = [...new Set(shorts.flatMap((one) => Object.keys(one)))]
  const middle = (name: string): number =>
    shorts.map((one: Amounts) => one[name] ?? 0).toSorted((a, b) => a - b)[
      Math.floor(shorts.length / 2)
    ]
  return {
    ...margins,
    ...Object.fromEntries(names.map((name) => [name, (margins[name] ?? 0) + middle(name)]))
  }
}
