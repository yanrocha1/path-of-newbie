import type { Ruled } from './ruling-number'

/** One ad, as the curve sees it. */
export type CurvePoint = Ruled & {
  /** What it asks, in divine by the rates of the hour it was read. */
  readonly divines: number
  /** When it was read, in ms. All that came in one answer have the same. */
  readonly readAt: number
  /** For how long it had been for sale by then; null when the site did not say. */
  readonly hours: number | null
}

export type Certainty = 'good' | 'medium' | 'low'
export type CurveValue = {
  readonly is: 'value'
  /** All three in divine. */
  readonly low: number
  readonly middle: number
  readonly high: number
  readonly certainty: Certainty
  /** What it misses by on the ads around, each search left out in turn: 1.3 is 30% off. */
  readonly typicalMiss: number
  readonly ads: number
  readonly searches: number
}
export type NoCurveValue = {
  readonly is: 'unknown'
  readonly why:
    /** Fewer than enough ads near this number, or none beyond it. */
    | 'not-covered'
    /** From too few looks at the site: what one search brings agrees with itself, not with the price. */
    | 'one-search'
    /** The ads around do not tell each other's price. */
    | 'unruly'
}

const HOUR = 60 * 60_000
/** Asked one after the other for the same copy, two looks are one. */
const SAME_LOOK_MS = 2 * 60_000
/** This far around, by proportion: ±18%. Measured in `curve-measure.test-support.ts`, as all below. */
const AROUND = 0.18
/** And one at least as near as this on each side. */
const BESIDE = 0.02
const FEWEST_ADS = 5
const FEWEST_SEARCHES = 2
const MOST_ADS = 80
const STEEPEST = 20
/** How wide the ads are that tell how much the curve misses by. */
const JUDGED = 0.3
const FEWEST_JUDGED = 8
/** Without enough of them to tell, it is taken to miss this much. */
const UNTOLD_MISS = 1.7
const UNTOLD_BAND = 2.5
const LEAST_BAND = 1.25
/** So many of the ads around fell inside the band. */
const IN_BAND = 0.9
const GOOD_MISS = 1.35
const MEDIUM_MISS = 1.6
const WORST_MISS = 2
const GOOD_BAND = 2
const MEDIUM_BAND = 2.6
/** Where the curve told the price of searches it never saw. Any other, gloves and physical weapons among
 *  them, has to show more before it speaks, and is never surer than low. */
export const PROVEN_CURVES: readonly string[] = ['body es', 'helmet es', 'boots es 30']
const UNPROVEN_SEARCHES = 4
const UNPROVEN_DAYS = 2
const UNPROVEN_MISS = 1.5
/** What was measured: from four days on, nobody knows how far prices went, so older ads say nothing. */
export const PROVEN_MS = 4 * 24 * HOUR
/** Told only by ads of another day, 19 in 20 of what was asked next was under the top raised this much.
 *  Too low is the worst mistake; the middle stays, for it was near what was paid. */
const FROM_ANOTHER_DAY_MS = 12 * HOUR
export const TOP_OF_ANOTHER_DAY = 1.6
/** One not sold for days asks too much. */
const weightOf = ({ hours }: CurvePoint): number =>
  hours === null || (hours >= 24 && hours <= 72) ? 0.7 : hours < 24 ? 1 : 0.35

type Weighed = { readonly at: number; readonly weight: number }

/** The value that has so much of the weight below it. */
export function weighedPart(all: readonly Weighed[], part = 0.5): number {
  const sorted = all.toSorted((a, b) => a.at - b.at)
  const enough = sorted.reduce((sum, { weight }) => sum + weight, 0) * part
  let sum = 0
  for (const { at, weight } of sorted) {
    sum += weight
    if (sum >= enough - 1e-9) {
      return at
    }
  }
  return Number.NaN
}

type Placed = {
  readonly x: number
  readonly y: number
  readonly look: number
  readonly weight: number
  readonly readAt: number
}

/** Each with the look at the site it came from. */
function placed(points: readonly CurvePoint[]): readonly Placed[] {
  let [look, last] = [0, -Infinity]
  return points
    .filter(({ value, divines }) => value > 0 && divines > 0)
    .toSorted((a, b) => a.readAt - b.readAt)
    .map((point) => {
      look += point.readAt - last > SAME_LOOK_MS ? 1 : 0
      last = point.readAt
      return {
        x: Math.log(point.value),
        y: Math.log(point.divines),
        look,
        weight: weightOf(point),
        readAt: point.readAt
      }
    })
}

const looksIn = (points: readonly Placed[]): number => new Set(points.map(({ look }) => look)).size

/** The straight line through those around, which never goes down as the number goes up. Each look at the
 *  site counts by the root of how many ads it brought: thirty of one search are not thirty opinions. */
function lineAt(
  all: readonly Placed[],
  x: number,
  fewestLooks: number
): { readonly y: number; readonly near: readonly Placed[] } | 'not-covered' | 'one-search' {
  const near = all
    .filter((one) => Math.abs(one.x - x) <= AROUND)
    .toSorted((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))
    .slice(0, MOST_ADS)
  const isBetween =
    near.some((one) => one.x <= x + BESIDE) && near.some((one) => one.x >= x - BESIDE)
  if (near.length < FEWEST_ADS || !isBetween) {
    return 'not-covered'
  }
  if (looksIn(near) < fewestLooks) {
    return 'one-search'
  }
  const many = new Map<number, number>()
  near.forEach(({ look }) => many.set(look, (many.get(look) ?? 0) + 1))
  const fair = near.map((one) => ({ ...one, weight: one.weight / Math.sqrt(many.get(one.look)!) }))
  const slopes = fair.flatMap((one, at) =>
    fair.slice(at + 1).flatMap((other) => {
      const run = other.x - one.x
      return Math.abs(run) > 0.01
        ? [{ at: (other.y - one.y) / run, weight: one.weight * other.weight * Math.abs(run) }]
        : []
    })
  )
  const slope = slopes.length > 0 ? Math.min(STEEPEST, Math.max(0, weighedPart(slopes))) : 0
  const y = weighedPart(
    fair.map((one) => ({ at: one.y - slope * (one.x - x), weight: one.weight }))
  )
  return { y, near }
}

/** How far the curve is from each ad around when it never saw the search that brought it. */
function missesAround(all: readonly Placed[], x: number): readonly number[] {
  const around = all
    .filter((one) => Math.abs(one.x - x) <= JUDGED)
    .toSorted((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))
    .slice(0, MOST_ADS)
  const others = new Map(
    [...new Set(around.map(({ look }) => look))].map(
      (look) => [look, all.filter((one) => one.look !== look)] as const
    )
  )
  return around.flatMap((one) => {
    const said = lineAt(others.get(one.look)!, one.x, 1)
    return typeof said === 'string' ? [] : [Math.abs(said.y - one.y)]
  })
}

const daysIn = (points: readonly Placed[]): number =>
  new Set(points.map(({ readAt }) => Math.floor(readAt / (24 * HOUR)))).size

/** What ads with about the same number ask. It says that it does not know outside what the ads cover, and
 *  where they do not tell each other's price. */
export function curveValue(
  points: readonly CurvePoint[],
  { curve, value }: Ruled,
  now: number
): CurveValue | NoCurveValue {
  const all = placed(
    points.filter((point) => point.curve === curve && now - point.readAt <= PROVEN_MS)
  )
  const isProven = PROVEN_CURVES.includes(curve)
  const x = Math.log(value)
  const said =
    value > 0 ? lineAt(all, x, isProven ? FEWEST_SEARCHES : UNPROVEN_SEARCHES) : 'not-covered'
  if (typeof said === 'string') {
    return { is: 'unknown', why: said }
  }
  if (!isProven && daysIn(said.near) < UNPROVEN_DAYS) {
    return { is: 'unknown', why: 'one-search' }
  }
  const misses = missesAround(all, x).map((at) => ({ at, weight: 1 }))
  const isTold = misses.length >= FEWEST_JUDGED
  const typicalMiss = isTold ? Math.exp(weighedPart(misses)) : UNTOLD_MISS
  if (typicalMiss > (isProven ? WORST_MISS : UNPROVEN_MISS)) {
    return { is: 'unknown', why: 'unruly' }
  }
  const band = isTold ? Math.max(LEAST_BAND, Math.exp(weighedPart(misses, IN_BAND))) : UNTOLD_BAND
  const newest = Math.max(...said.near.map(({ readAt }) => readAt))
  const middle = Math.exp(said.y)
  return {
    is: 'value',
    low: middle / band,
    middle,
    high: middle * band * (now - newest > FROM_ANOTHER_DAY_MS ? TOP_OF_ANOTHER_DAY : 1),
    certainty:
      !isProven || typicalMiss > MEDIUM_MISS || band > MEDIUM_BAND
        ? 'low'
        : typicalMiss > GOOD_MISS || band > GOOD_BAND
          ? 'medium'
          : 'good',
    typicalMiss,
    ads: said.near.length,
    searches: looksIn(said.near)
  }
}
