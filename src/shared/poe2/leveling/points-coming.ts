import { LAST_LEVEL } from './act-levels'
import type { ActPoints } from './guide-acts'
import { costIn, type TreeStage } from './guide-points'
import type { PointsLeft } from './points-left'

/** How many levels before a change of phase the person hears of it. */
export const LEVELS_BEFORE = 2

const NOT_YET = { isSeen: false, isPast: false, isNow: false, isSure: false }
export type Step = ActPoints & { readonly asks: NonNullable<ActPoints['asks']> }
/** One tree that only grows, from one change to the next. */
export type Stretch = { readonly turn: Step | null; readonly steps: readonly Step[] }

/** What a stage still marks and only its later levels give, until the next one begins. */
export function spreadOver(
  wanted: number,
  from: number,
  end: number,
  room: (when: number) => number
): { readonly take: number; readonly level: number } | undefined {
  const take = Math.min(wanted, room(end))
  let when = from
  while (when < end && room(when) < take) {
    when += 1
  }
  return take > 0 ? { take, level: when } : undefined
}

type Coming = {
  readonly stretches: readonly Stretch[]
  /** Every point of the trees until now. */
  readonly before: ReadonlySet<number>
  /** The tree the first of them changes. */
  readonly tree: TreeStage
  /** What the person will have of what the game shows, once they did what is due. */
  readonly held: ReadonlySet<number>
  /** Points the plan asks for before them. */
  readonly asked: number
  readonly level: number | null
  /** How many points the person may put in from now until a level. */
  readonly most: (when: number) => number
}

/** The changes still to come. Nobody gives back a point they do not have: in a change that is near, only
 *  those the game shows; in one far away, also those that the plan itself asks for until then and that
 *  fit nowhere else. */
export function comingLeft({
  stretches,
  before,
  tree,
  held,
  asked,
  level,
  most
}: Coming): ReadonlyMap<ActPoints, PointsLeft> {
  const left = new Map<ActPoints, PointsLeft>()
  const known = new Set(before)
  const has = new Set(held)
  let old = tree
  /** Points the person will have by then, and nobody knows which: those that stay come first. */
  let unnamed = asked
  /** All they will have put in by then, but for what they gave back. */
  let used = asked
  for (const [at, { turn, steps }] of stretches.entries()) {
    const heldIn = (one: TreeStage): number =>
      costIn(
        one,
        [...has].filter((id) => one.has.has(id))
      )
    if (turn) {
      const { tree: next } = turn.asks
      const isNear = level !== null && (turn.level ?? 0) - level <= LEVELS_BEFORE
      const gone = [...has].filter((id) => known.has(id) && !next.has.has(id))
      const staying = [...old.has].filter((id) => next.has.has(id) && !has.has(id))
      const unfit = Math.max(0, unnamed - costIn(old, staying))
      const gives = costIn(old, gone) + (isNear ? 0 : unfit)
      gone.forEach((id) => has.delete(id))
      unnamed -= isNear ? 0 : unfit
      used -= gives
      const goes = turn.moves ?? 0
      const moves = isNear ? (turn.turn?.moved.filter((id) => has.has(id)).length ?? 0) : goes
      left.set(turn, { ...turn, ...NOT_YET, back: gives, moves, take: 0 })
    }
    for (const one of steps) {
      const { tree: next, upTo } = one.asks
      const by = one.level ?? LAST_LEVEL
      const wanted = (one === turn ? costIn(next, next.has) : upTo) - heldIn(next) - unnamed
      const room = level === null ? one.take : most(by) - used
      const take = Math.max(0, Math.min(wanted, room))
      unnamed += take
      used += take
      const rest =
        level !== null && one === steps.at(-1)
          ? spreadOver(
              wanted - take,
              by,
              (stretches[at + 1]?.steps[0]?.level ?? LAST_LEVEL + 1) - 1,
              (when) => most(when) - used
            )
          : undefined
      const { back, moves } = left.get(one) ?? { ...one, ...NOT_YET }
      const isEmpty = take + back + (moves ?? 0) === 0 && !rest
      const isSeen = isEmpty && wanted <= 0
      const there = heldIn(next) + unnamed
      left.set(one, {
        ...one,
        ...NOT_YET,
        take,
        back,
        moves,
        isSeen,
        isPast: isEmpty && !isSeen,
        ...(rest && { rest: { ...rest, upTo: there + rest.take } })
      })
      unnamed += rest?.take ?? 0
      used += rest?.take ?? 0
      next.has.forEach((id) => known.add(id))
      old = next
    }
  }
  return left
}
