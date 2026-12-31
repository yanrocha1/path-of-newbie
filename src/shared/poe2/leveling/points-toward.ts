import { nearestNamed } from '../live/next-point'
import type { Poe2CompactTree } from '../tree'
import type { ActPoints } from './guide-acts'
import { costIn, type OfAct, type TreeStage } from './guide-points'

/** More of them would not be read. */
const MOST = 3

/** The named points each step of the tree leads to, in the order the app always takes them: the
 *  nearest one first. A step whose points are not beside any other names none. */
export function withToward(
  all: readonly OfAct[],
  stages: readonly TreeStage[],
  tree: Poe2CompactTree,
  starts: readonly number[]
): readonly OfAct[] {
  let held = new Set(starts)
  return all.map(({ act, points }) => {
    const stage = stages.find(({ key }) => key === points.key)
    if (!stage) {
      return { act, points }
    }
    held = new Set([...held].filter((id) => stage.has.has(id) || starts.includes(id)))
    const missing = new Set([...stage.has].filter((id) => !held.has(id) && tree.nodes[String(id)]))
    const came: number[] = []
    const toward: NonNullable<ActPoints['toward']>[number][] = []
    for (;;) {
      const next = nearestNamed(tree, held, missing)
      if (!next || costIn(stage, [...came, next.point]) > points.take) {
        break
      }
      came.push(next.point)
      held.add(next.point)
      missing.delete(next.point)
      const { id, kind, name } = tree.nodes[String(next.point)]!
      if (kind === 'notable' || kind === 'keystone') {
        toward.push({ id, name })
      }
    }
    return {
      act,
      points: toward.length > 0 ? { ...points, toward: toward.slice(0, MOST) } : points
    }
  })
}
