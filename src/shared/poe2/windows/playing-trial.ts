import { fields, listOf, wholeOrNull } from './fields'

/** When to take a point of the ascendancy. */
export type PlayingTrial = {
  readonly point: number
  readonly place: number
  /** The point it is chosen inside of. */
  readonly inside?: number
  readonly isNow?: boolean
}

/** What the map says of the ascendancy's points. */
export type PlayingTrials = {
  /** The place of each still to take, where the build says it. */
  readonly trials?: readonly PlayingTrial[]
  /** Those of the build the person is known to have. */
  readonly won?: readonly number[]
  /** There are points to take, and the build does not say which one comes now. */
  readonly trialOpen?: boolean
  /** All of those still to take. */
  readonly inner?: readonly number[]
}

const MOST = 1_000_000
const MOST_POINTS = 24

function readTrial(raw: unknown): PlayingTrial | null {
  const from = fields(raw, 'trial')
  const point = wholeOrNull(from.point, MOST)
  const place = wholeOrNull(from.place, 8)
  const inside = wholeOrNull(from.inside, MOST)
  return point && place
    ? { point, place, ...(inside && { inside }), ...(from.isNow === true && { isNow: true }) }
    : null
}

const pointsIn = (raw: unknown): readonly number[] =>
  listOf(raw, MOST_POINTS, (id) => wholeOrNull(id, MOST) || null)

export const readTrials = (from: Record<string, unknown>): PlayingTrials => ({
  ...(from.trials !== undefined && { trials: listOf(from.trials, MOST_POINTS, readTrial) }),
  ...(from.won !== undefined && { won: pointsIn(from.won) }),
  ...(from.trialOpen === true && { trialOpen: true }),
  ...(from.inner !== undefined && { inner: pointsIn(from.inner) })
})
