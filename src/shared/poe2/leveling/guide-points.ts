import { actOf, LAST_LEVEL, span } from './act-levels'
import { CAMPAIGN } from './campaign-table'
import type { ActPoints } from './guide-acts'
import { ENDGAME_ACT, LEVELING_ACTS, type LevelingActId } from './leveling-types'

/** A stage of the guide with a tree: what it marks, and how many of those are of each set of weapons. */
export type TreeStage = {
  readonly key: string
  readonly level: number
  readonly has: ReadonlySet<number>
  /** Only in a tree with points of one set of weapons. */
  readonly ofOne?: ReadonlySet<number>
  readonly ofTwo?: ReadonlySet<number>
}
/** What these cost in points of the levels: one of each set of weapons is a single one. */
export function costIn({ ofOne, ofTwo }: TreeStage, ids: Iterable<number>): number {
  let [every, one, two] = [0, 0, 0]
  for (const id of ids) {
    const [isOne, isTwo] = [ofOne?.has(id) === true, ofTwo?.has(id) === true]
    every += Number(!isOne && !isTwo)
    one += Number(isOne)
    two += Number(isTwo)
  }
  return every + Math.max(one, two)
}
/** With which weapons a point counts. A tree with no sets says nothing of them: with any, as one that is
 *  in both. */
function setOf({ ofOne, ofTwo }: TreeStage, id: number): 0 | 1 | 2 {
  const [isOne, isTwo] = [ofOne?.has(id) === true, ofTwo?.has(id) === true]
  return isOne === isTwo ? 0 : isOne ? 1 : 2
}
const isSame = (one: TreeStage, other: TreeStage, id: number): boolean =>
  setOf(one, id) === setOf(other, id)
type Turn = NonNullable<ActPoints['turn']>
export type OfAct = { readonly act: LevelingActId; readonly points: ActPoints }

const REWARDS = CAMPAIGN.rewards.map(({ level, gives }) => ({ level, points: gives.points ?? 0 }))

/** The most a tree can mark at this level: one for each level, and those of the campaign, which are
 *  spent once in each set of weapons. */
export function mostAt(level: number, ofSets: readonly [number, number] = [0, 0]): number {
  const given = REWARDS.reduce(
    (sum, one) => sum + (one.level !== null && one.level <= level ? one.points : 0),
    0
  )
  return level - 1 + given + Math.min(given, ...ofSets)
}

/** A stage of any build, with how many points its tree marks. */
export type StageOfPoints = {
  /** Null when the build does not say from which level it is. */
  readonly level: number | null
  /** Its last level, where the build says it. */
  readonly until?: number | null
  readonly ofSets?: readonly [number, number]
}

/** The most points somebody can have by the end of each stage. A guide may mark the finished tree from
 *  the first level on. With no level nobody can tell, and in the maps a stage is a goal by itself. */
export function mostInStages(stages: readonly StageOfPoints[]): readonly number[] {
  return stages.map(({ level, until, ofSets = [0, 0] }, at) => {
    const next = stages.slice(at + 1).find((one) => (one.level ?? 0) > (level ?? LAST_LEVEL))
    const end = until ?? (next?.level ? next.level - 1 : LAST_LEVEL)
    return level === null || actOf(end) === ENDGAME_ACT ? Infinity : mostAt(end, ofSets)
  })
}

/** The points of each act. A guide marks one tree for many levels, as 56 points from the first one on:
 *  each act asks only for those somebody can have by its end, at the level that has them. */
export function guidePoints(every: readonly TreeStage[]): readonly OfAct[] {
  // Many a stage changes only gems or pieces.
  const stages = every.filter((stage, at) => {
    const before = every[at - 1]
    return (
      before?.has.size !== stage.has.size ||
      [...stage.has].some((id) => !before.has.has(id) || !isSame(before, stage, id))
    )
  })
  const all: OfAct[] = []
  let before: TreeStage | null = null
  /** What the guide marked and no act asked for yet. */
  let left = 0
  stages.forEach((stage, at) => {
    const { key, level, has } = stage
    const whole = costIn(stage, has)
    const give = (
      act: LevelingActId,
      from: number,
      take: number,
      back: number,
      turn?: Turn,
      isGradual = false
    ): void => {
      const moves = turn?.moved.length ?? 0
      if (take + back + moves > 0) {
        left -= take
        all.push({
          act,
          points: {
            key,
            take,
            back,
            level: from,
            why: null,
            ...(moves > 0 && { moves }),
            ...(turn && { turn }),
            ...(isGradual && { isGradual }),
            asks: { tree: stage, upTo: whole - left }
          }
        })
      }
    }
    const fitsAt = (when: number): number =>
      Math.min(left, Math.max(0, mostAt(when) - (whole - left)))
    const old = before
    const had: ReadonlySet<number> = old?.has ?? new Set()
    // One that only changes of set stays: nobody has to do without it.
    const gone = [...had].filter((id) => !has.has(id))
    const came = [...has].filter((id) => !had.has(id))
    const stay = [...has].filter((id) => had.has(id))
    const moved = old ? stay.filter((id) => !isSame(old, stage, id)) : []
    // The levels may not have given all of the old one: nobody gives back more than they had.
    const marked = old ? costIn(old, had) : 0
    const held = old ? marked - left : 0
    const staying = old ? costIn(old, stay) : 0
    const back = Math.min(held, marked - staying)
    left = whole - Math.max(0, costIn(stage, stay) - (staying - (held - back)))
    before = stage
    if (old && gone.length + moved.length > 0) {
      // A guide that already marked more than fits counts the change by itself, and so does its list.
      const take = held > mostAt(level) ? left : fitsAt(level)
      give(actOf(level), level, take, back, { gone, came, moved })
    }

    const next = stages[at + 1]
    const end = next ? Math.max(level, next.level - 1) : LAST_LEVEL
    for (const act of LEVELING_ACTS.filter((one) => one >= actOf(level) && one <= actOf(end))) {
      const from = Math.max(level, span(act).from)
      const to = Math.min(end, span(act).end)
      // In the maps a stage is a goal by itself, whatever the level that ends it.
      const take = act === ENDGAME_ACT ? left : fitsAt(to)
      let when = from
      // After a change of tree, the rest of it comes with the levels.
      const isAfterTurn = all.at(-1)?.points.turn !== undefined && all.at(-1)?.points.key === key
      while ((act !== ENDGAME_ACT || isAfterTurn) && when < to && fitsAt(when) < take) {
        when += 1
      }
      give(act, when, take, 0, undefined, when > from)
    }
  })
  return all
}
