import type { Poe2Build } from '../build'
import { saidLevel, treeIn } from '../build/build-view'
import { phasesOf, type BuildPhase } from '../build/phases'
import { mostInStages } from '../leveling/guide-points'
import type { Poe2CompactTree } from '../tree'
import { supposedFrom } from './point-clicks'
import { pointsAhead, type PathStage } from './points-ahead'
import { setPath } from './set-path'
import type { PointStep } from './set-order'
import { countMissing, inOrder, pointsOf, type Goal, type PointsOwner } from './way-ahead'

/** The build's stages for the path; with none, its only tree, worn from the file's own level. */
export function pathStages(
  build: Poe2Build,
  phases: readonly BuildPhase[] = phasesOf(build)
): readonly PathStage[] {
  const { activeTreeIndex } = build.sets
  const ownLevel = saidLevel(build)
  const pointsIn = (treeIndex: number): readonly number[] => {
    const spec = treeIn(build, treeIndex)
    return spec ? [...pointsOf(spec)] : []
  }
  return phases.length === 0
    ? [{ level: ownLevel, points: pointsIn(activeTreeIndex) }]
    : phases.map(({ level, until, lastLevel, selection: { treeIndex } }) => {
        const spec = treeIn(build, treeIndex)
        return {
          level: level ?? (treeIndex === activeTreeIndex ? ownLevel : null),
          points: pointsIn(treeIndex),
          until: until ?? lastLevel,
          ofSets: [spec?.weaponSet1Nodes.length ?? 0, spec?.weaponSet2Nodes.length ?? 0]
        }
      })
}

/** What is missing of the stage they walk to: no more than its levels give, whatever the guide marks. */
export function missingOf(
  build: Poe2Build,
  tree: Poe2CompactTree,
  { phase, missing, left }: Goal
): { readonly left: number; readonly inAscendancy: number } {
  const all = countMissing(tree, missing)
  if (left !== undefined) {
    return { ...all, left }
  }
  const phases = phasesOf(build)
  const at = phase ? phases.findIndex(({ key }) => key === phase.key) : -1
  const stages = pathStages(build, phases)
  if (at === -1) {
    return all
  }
  const isPassive = (id: number): boolean => {
    const node = tree.nodes[String(id)]
    return node !== undefined && !node.ascendancy && node.kind !== 'class-start'
  }
  const held = stages[at]!.points.filter((id) => isPassive(id) && !missing.has(id)).length
  return { ...all, left: Math.min(all.left, Math.max(0, mostInStages(stages)[at]! - held)) }
}

/** The points these many of the levels put, by the steps of the way. */
export function stepsWithin(steps: readonly PointStep[], points: number): readonly number[] {
  const ids: number[] = []
  let left = points
  for (const step of steps) {
    if (step.points > left || left <= 0) {
      break
    }
    left -= step.points
    ids.push(...step.put.map(({ id }) => id))
  }
  return [...new Set(ids)]
}

type Counted = PointsOwner & { readonly level: number | null; readonly said?: number }

/** The points to walk on from. When the person says they have more than the game told, the ones it did
 *  not tell are supposed to be the next of the way, so that no screen offers a point they must
 *  already have. Never to be shown as theirs. */
export function takenAsSaid(
  build: Poe2Build,
  tree: Poe2CompactTree,
  { said, ...who }: Counted
): readonly number[] {
  if (said === undefined) {
    return who.taken
  }
  const { level, taken, dropped } = who
  // What they said of each set already has these points in it.
  const sets = setPath(build, tree, { ...who, rooms: undefined })
  if (sets) {
    return [...taken, ...stepsWithin(sets.steps, said - sets.counts.points)]
  }
  const path = pointsAhead({ tree, stages: pathStages(build), level, taken })
  // Counted as the game does: without the ascendancy's, nor the place where the class begins.
  const read = path.taken.filter((id) => !tree.nodes[String(id)]?.ascendancy).length
  const order = inOrder(path.next, build, tree, who).map(({ id }) => id)
  const more = supposedFrom(order, { tree, held: taken, dropped }).slice(
    0,
    Math.max(0, said - read)
  )
  return more.length > 0 ? [...taken, ...more] : taken
}
