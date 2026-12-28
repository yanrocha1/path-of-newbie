import { CAMPAIGN } from '../../../shared/poe2/leveling/campaign-table'
import { levelForPoints } from '../../../shared/poe2/live/level-points'
import { graphIn } from '../../../shared/poe2/live/points-ahead'
import { putInOrder, wayThrough } from '../../../shared/poe2/live/set-order'
import {
  countSets,
  isPaid,
  keyOf,
  put,
  standing,
  type Ground,
  type Placed,
  type PointIn
} from '../../../shared/poe2/live/weapon-sets'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'
import type { PlannerPoint } from '../build/planner-points'
import type { LevelledStage } from './stage-levels'

/** The levels are a guess, and somebody a little ahead of it still has to see where to go. */
const LEAD = 3
/** The last trials are of the maps, and no level is written for them. */
const MAPS_FROM = 65

const unitOf = ({ node, weaponSet }: PlannerPoint): PointIn => ({ id: node, set: weaponSet })

function trialLevel(point: number): number {
  const trial = CAMPAIGN.ascensions.find(({ upTo }) => point <= upTo)
  return trial?.level ?? MAPS_FROM
}

/** The new points that join again what lost its way here: the old way left with the stage before. */
function joining(ground: Ground, placed: Placed, fresh: readonly PointIn[]): readonly PointIn[] {
  const { near } = graphIn(ground.tree)
  const joined: PointIn[] = []
  let now = placed
  while (true) {
    const { loose } = standing(ground.tree, now, ground.starts)
    const left = fresh.filter((one) => !joined.includes(one))
    const isBesideLoose = ({ id, set }: PointIn): boolean =>
      loose.some(
        (one) => (set === 0 || one.set === 0 || set === one.set) && near(id).includes(one.id)
      )
    const way = loose.length > 0 ? wayThrough(ground, now, left, isBesideLoose) : null
    if (!way) {
      return joined
    }
    joined.push(...way)
    now = way.reduce(put, now)
  }
}

/** Path of Building keeps the points of a stage, not when each one is taken: all of them from its first
 *  level on would hide which is next. Here each comes near the level that can pay it, on the way to the
 *  nearest big one, as the app itself says the next point. */
export function levelledPoints(
  points: readonly PlannerPoint[],
  stages: readonly LevelledStage[],
  starts: readonly number[],
  tree: Poe2CompactTree
): PlannerPoint[] {
  const ground = { tree, starts: new Set(starts) }
  return stages.flatMap((stage) => {
    const here = points.filter(({ from }) => from === stage.from)
    const isKept = ({ node }: PlannerPoint): boolean =>
      points.some((other) => other.node === node && other.to === stage.from - 1)
    const kept = here.filter(isKept)
    const fresh = here.filter((point) => !isKept(point))
    const held = [
      ...points.filter(({ from, to }) => from < stage.from && to >= stage.from),
      ...kept
    ]
    const isOfLevels = ({ node }: PlannerPoint): boolean => isPaid(tree.nodes[String(node)])
    const placed = held
      .filter(isOfLevels)
      .reduce<Placed>((all, point) => put(all, unitOf(point)), new Map())
    const paid = new Map(fresh.filter(isOfLevels).map((point) => [keyOf(unitOf(point)), point]))
    const at = (point: PlannerPoint, level: number): PlannerPoint => ({
      ...point,
      from: Math.min(stage.to, Math.max(stage.from, level))
    })
    const units = [...paid.values()].map(unitOf)
    const first = joining(ground, placed, units)
    const joined = first.reduce(put, placed)
    const rest = units.filter((one) => !first.includes(one))
    let count = countSets(joined).points
    const ofTree = putInOrder(ground, joined, rest).flatMap((step) => {
      count += step.points
      return step.put.map((one) => at(paid.get(keyOf(one))!, levelForPoints(count) - LEAD))
    })
    const trialsDone = held.filter(({ ofAscendancy }) => ofAscendancy).length
    const ofTrials = fresh
      .filter(({ ofAscendancy }) => ofAscendancy)
      .map((point, index) => at(point, trialLevel(trialsDone + index + 1)))
    const others = fresh.filter((point) => !point.ofAscendancy && !isOfLevels(point))
    const back = first.map((one) => at(paid.get(keyOf(one))!, stage.from))
    return [...kept, ...back, ...others, ...ofTree, ...ofTrials].toSorted((a, b) => a.from - b.from)
  })
}
