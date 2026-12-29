import { listedRange, type Listed } from '../trade'
import type { RateOf } from '../trade/asked-range'
import { bothValues, liveValue } from './both-values'
import { curveValue, type CurvePoint, type CurveValue } from './curve'

/** One ad whose price was hidden from the curve. Positive misses are too high. */
export type Hidden = { readonly miss: number; readonly isIn: boolean; readonly value: CurveValue }
export type Tried = { readonly hidden: readonly Hidden[]; readonly unknown: number }

function tried(known: readonly CurvePoint[], asked: readonly CurvePoint[]): Tried {
  const hidden = asked.flatMap((one) => {
    const value = curveValue(known, one, one.readAt)
    return value.is === 'value'
      ? [
          {
            miss: Math.log(value.middle / one.divines),
            isIn: one.divines >= value.low && one.divines <= value.high,
            value
          }
        ]
      : []
  })
  return { hidden, unknown: asked.length - hidden.length }
}

const together = (all: readonly Tried[]): Tried => ({
  hidden: all.flatMap(({ hidden }) => hidden),
  unknown: all.reduce((sum, { unknown }) => sum + unknown, 0)
})
const looksOf = (points: readonly CurvePoint[]): readonly number[] => [
  ...new Set(points.map(({ readAt }) => readAt))
]
const dayOf = (at: number): string => new Date(at).toISOString().slice(8, 10)

/** Always the same draw, for the same number. */
function drawing(seed: number): () => number {
  let state = seed + 1
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

const HALVINGS = 12
/** Half of the searches tell the price of what the other half brought, and then the other way around. */
export const byHalves = (points: readonly CurvePoint[]): Tried =>
  together(
    Array.from({ length: HALVINGS }, (_, seed) => {
      const draw = drawing(seed)
      const looks = looksOf(points)
        .map((look) => ({ look, at: draw() }))
        .toSorted((a, b) => a.at - b.at)
        .map(({ look }) => look)
      const half = new Set(looks.slice(0, Math.ceil(looks.length / 2)))
      const [one, other] = [true, false].map((is) =>
        points.filter(({ readAt }) => half.has(readAt) === is)
      ) as [CurvePoint[], CurvePoint[]]
      return together([tried(one, other), tried(other, one)])
    })
  )

/** Each search told by all the others. */
export const bySearch = (points: readonly CurvePoint[]): Tried =>
  together(
    looksOf(points).map((look) =>
      tried(
        points.filter(({ readAt }) => readAt !== look),
        points.filter(({ readAt }) => readAt === look)
      )
    )
  )

/** What was read up to one day tells what is asked in the days after it. */
export const byDay = (points: readonly CurvePoint[], last: string): Tried =>
  tried(
    points.filter(({ readAt }) => dayOf(readAt) <= last),
    points.filter(({ readAt }) => dayOf(readAt) > last)
  )

const part = (all: readonly unknown[], some: readonly unknown[]): string =>
  all.length > 0 ? `${Math.round((some.length / all.length) * 100)}%` : '-'

export const typical = (misses: readonly number[]): number =>
  Math.exp(misses.map(Math.abs).toSorted((a, b) => a - b)[Math.floor(misses.length / 2)] ?? 0)

export function row(name: string, { hidden, unknown }: Tried): string {
  const misses = hidden.map(({ miss }) => miss)
  const within = (times: number) => misses.filter((miss) => Math.abs(miss) <= Math.log(times))
  const widths = hidden.map(({ value }) => Math.log(value.high / value.middle))
  return [
    name,
    hidden.length + unknown,
    part([...hidden, ...Array.from({ length: unknown })], Array.from({ length: unknown })),
    hidden.length > 0 ? typical(misses).toFixed(2) : '-',
    part(misses, within(1.5)),
    part(misses, within(2)),
    `${part(
      misses,
      misses.filter((miss) => miss > Math.log(1.5))
    )} / ${part(
      misses,
      misses.filter((miss) => miss < -Math.log(1.5))
    )}`,
    part(
      hidden,
      hidden.filter(({ isIn }) => isIn)
    ),
    hidden.length > 0 ? typical(widths).toFixed(2) : '-'
  ].join(' | ')
}

const HOUR = 60 * 60_000
const MOST_READ = 10
/** What the search asks of the number of the item. */
const ASKED = 0.96
export type Joined = {
  readonly live: number
  readonly both: number | null
  readonly isApart: boolean
  readonly isIn: boolean
  readonly wasIn: boolean
}

/** A pretend search among the real ads of the same moment, the hidden one left out, joined with the curve of
 *  all the other searches. `inflate` is a search that came back wrong by so many times. */
export function joined(points: readonly CurvePoint[], inflate = 1): readonly Joined[] {
  const DIVINE = 360
  const inExalted: RateOf = (currency) =>
    currency === 'divine' ? DIVINE : currency === 'exalted' ? 1 : null
  return points.flatMap((one) => {
    const now = one.readAt
    const found = points
      .filter((ad) => ad !== one && ad.readAt === now && ad.value >= one.value * ASKED)
      .toSorted((a, b) => a.divines - b.divines)
      .slice(0, MOST_READ)
      .map(({ divines, hours }): Listed => ({
        amount: divines * inflate,
        currency: 'divine',
        instant: true,
        listedAt: hours === null ? null : now - hours * HOUR
      }))
    const range = found.length >= 3 ? listedRange(found, inExalted, { now }) : null
    const live = range && liveValue(range, found, inExalted, now)
    const curve = curveValue(
      points.filter(({ readAt }) => readAt !== now),
      one,
      now
    )
    const both = live && curve.is === 'value' ? bothValues(curve, live, DIVINE) : null
    const asks = one.divines * DIVINE
    return live && both
      ? [
          {
            live: Math.log(Math.sqrt(live.low * live.high) / asks),
            both: both.middle === null ? null : Math.log(both.middle / asks),
            isApart: both.isApart,
            isIn: asks >= both.low * 0.999 && asks <= both.high * 1.001,
            wasIn: asks >= live.low * 0.999 && asks <= live.high * 1.001
          }
        ]
      : []
  })
}
