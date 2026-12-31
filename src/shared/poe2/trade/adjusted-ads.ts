// What the search of the lines the person chose found, beside the item itself.
import type { Adjustable, AdjustChosen, AdjustedWorth } from './adjust-lines'
import { keysOf } from './adjust-search'
import type { Listed } from './listed'
import { asFloor } from './listed-range'

/** One for sale, for the person to look at. It never says who sells it. */
export type AdjustedAd = {
  readonly amount: number
  /** The site's own short name, as "exalted" or "alch". */
  readonly currency: string
  /** In ms. */
  readonly listedAt: number | null
  readonly itemLevel: number | null
  /** What it has of each line that was asked for, by its key. Null when the ad does not say. */
  readonly has: Readonly<Record<string, number | null>>
}

type Line = Adjustable['lines'][number]

const valueIn = ({ gives = {} }: Listed, line: Line): number | undefined => {
  const key = keysOf(line).find((one) => Object.hasOwn(gives, one))
  return key === undefined ? undefined : gives[key]
}

/** The cheapest first, as far as the app knows the rate of every coin; else as the site gave them. */
export function adsFound(
  { lines }: Adjustable,
  chosen: readonly AdjustChosen[],
  listed: readonly Listed[],
  inExalted: (currency: string) => number | null
): readonly AdjustedAd[] {
  const asked = lines.filter(
    ({ key, value }) => value !== null && chosen.some((one) => one.key === key)
  )
  const atOnce = listed.filter(({ instant }) => instant)
  const asks = new Map(
    atOnce.map((ad) => [ad, ad.amount * (inExalted(ad.currency) ?? Number.NaN)] as const)
  )
  const isKnown = [...asks.values()].every(Number.isFinite)
  return (isKnown ? atOnce.toSorted((a, b) => asks.get(a)! - asks.get(b)!) : atOnce).map((ad) => ({
    amount: ad.amount,
    currency: ad.currency,
    listedAt: ad.listedAt ?? null,
    itemLevel: ad.itemLevel ?? null,
    has: Object.fromEntries(asked.map((line) => [line.key, valueIn(ad, line) ?? null]))
  }))
}

/** With none for sale, the line to let go first: the one people pay the least for. Null with only one. */
export function firstToLetGo(
  { lines }: Adjustable,
  chosen: readonly AdjustChosen[]
): string | null {
  const asked = lines.filter(({ key }) => chosen.some((one) => one.key === key))
  const [least] = asked.toSorted((a, b) => a.weight - b.weight)
  return asked.length > 1 && least && least.weight < Infinity ? least.key : null
}

/** Not more than a rounding of the site. */
const SAME = 1.001

/** Every one of them has less than the item, or as much, in all of its lines, asked for or not. */
function isAboveAll({ lines }: Adjustable, listed: readonly Listed[]): boolean {
  const own = lines.filter(({ cannot, number }) => !cannot && number !== 'resistance')
  return (
    listed.length > 0 &&
    listed.every((ad) => {
      const parts = own.flatMap((line) => {
        const value = valueIn(ad, line)
        // A number of the whole piece that the site left out says nothing.
        return value === undefined && line.number
          ? []
          : [
              {
                own: line.value ?? 1,
                ad: value === undefined ? 0 : line.value === null ? 1 : value
              }
            ]
      })
      return (
        ad.gives !== undefined &&
        parts.every((one) => one.ad <= one.own * SAME) &&
        parts.some((one) => one.ad * SAME < one.own)
      )
    })
  )
}

/** What they ask is only from where a better item goes up. */
export const fromAllBelow = (
  worth: AdjustedWorth,
  of: Adjustable,
  listed: readonly Listed[]
): AdjustedWorth =>
  worth.is === 'range' && !worth.atLeast && isAboveAll(of, listed)
    ? { ...worth, ...asFloor(worth) }
    : worth
