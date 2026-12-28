import { mostInStages } from '../../../../shared/poe2/leveling'
import type { PathStage, PointsAhead } from '../../../../shared/poe2/live/points-ahead'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import type { Poe2Build } from '../../../../shared/poe2/build'
import {
  costOfIds,
  leftUntil,
  treesNear,
  type SetPath
} from '../../../../shared/poe2/live/set-path'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { countSets } from '../../../../shared/poe2/live/weapon-sets'

const FREE: readonly string[] = ['class-start', 'ascendancy-start', 'mastery']

/** The points of the passive tree, as the game counts them: the place where it begins costs nothing,
 *  and the ascendancy's are won in its trials and counted apart. The one rule wherever the app tells
 *  how many there are. */
export const passivesOf = (tree: Poe2CompactTree, points: Iterable<number>): readonly number[] =>
  [...new Set(points)].filter((id) => {
    const node = tree.nodes[String(id)]
    return node !== undefined && node.ascendancy === undefined && !FREE.includes(node.kind)
  })

/** What these points cost somebody who follows this build: one in each set of weapons is a single point
 *  of the levels. */
export const pointsSpent = (
  tree: Poe2CompactTree,
  taken: Iterable<number>,
  build: Poe2Build | null,
  { level, enteredAt }: Pick<Poe2LiveCharacter, 'level' | 'enteredAt'>
): number => {
  const trees = build && treesNear(build, tree, level, enteredAt)
  return trees ? costOfIds(tree, taken, trees) : passivesOf(tree, taken).length
}

/** `stageCounts` for a build with points of one set of weapons. */
export function setCounts(
  path: SetPath,
  stages: readonly PathStage[]
): ReturnType<typeof stageCounts> {
  const most = mostInStages(stages.map(({ level, until }) => ({ level, until })))
  const leftIn = (at: number): number => (at < path.stage ? 0 : leftUntil(path, at, stages))
  const filled = stages.findIndex((_, at) => leftIn(at) > 0)
  const goal = filled === -1 ? (path.steps[0]?.stage ?? null) : filled
  return {
    wholeAt: path.wanted.map((placed, at) => Math.min(countSets(placed).points, most[at]!)),
    goal,
    left:
      filled === -1
        ? path.steps.reduce((sum, one) => sum + (one.stage === goal ? one.points : 0), 0)
        : leftIn(filled)
  }
}

/** How many the person has, and how many the build ends with. */
export function countPoints(
  tree: Poe2CompactTree,
  stages: readonly PathStage[],
  taken: readonly number[]
): { readonly count: number; readonly total: number } {
  return {
    count: passivesOf(tree, taken).length,
    total: passivesOf(tree, stages.at(-1)?.points ?? []).length
  }
}

/** How many points each stage has for somebody who reaches its end: never more than its levels give,
 *  even where the guide marks the finished tree from the first one on. */
export function pointsByStage(
  tree: Poe2CompactTree,
  stages: readonly PathStage[]
): readonly number[] {
  const most = mostInStages(stages)
  return stages.map(({ points }, at) => Math.min(passivesOf(tree, points).length, most[at]!))
}

/** Where each stage is whole, which of them is being filled, and how many points that takes. */
export function stageCounts(
  tree: Poe2CompactTree,
  stages: readonly PathStage[],
  next: PointsAhead['next'],
  /** The stage they are in, and the points they hold that the build still wants. */
  { stage: now, held }: { readonly stage: number; readonly held: number }
): { readonly wholeAt: readonly number[]; readonly goal: number | null; readonly left: number } {
  const most = mostInStages(stages)
  const leftIn = (at: number): number =>
    at < now ? 0 : Math.min(next.filter(({ stage }) => stage <= at).length, most[at]! - held)
  // With all that fits already taken, what comes is of the next stage.
  const filled = stages.findIndex((_, at) => leftIn(at) > 0)
  const goal = filled === -1 ? (next[0]?.stage ?? null) : filled
  return {
    wholeAt: pointsByStage(tree, stages),
    goal,
    left: filled === -1 ? next.filter(({ stage }) => stage === goal).length : leftIn(filled)
  }
}
