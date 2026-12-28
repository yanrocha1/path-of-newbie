import { treeIn, type Poe2Build } from '../../../shared/poe2/build'
import { phasesOf, phaseAtLevel } from '../../../shared/poe2/build/phases'
import { stagesFor, type EnteredAt } from '../../../shared/poe2/live/entered-at'
import { buildHasSets } from '../../../shared/poe2/live/weapon-sets'
import type { PassivePoints } from './passive-points'

/** The same points, knowing in which set of weapons the build wants each: one in each set costs a single
 *  point of the levels, and the log never says which set it was. */
export function withSets(
  points: PassivePoints,
  build: Poe2Build | null,
  level: number | null,
  enteredAt?: EnteredAt
): PassivePoints {
  if (!build || !buildHasSets(build)) {
    return points
  }
  const phases = phasesOf(build)
  const now = level === null ? null : phaseAtLevel(phases, level)
  const at = now ? phases.indexOf(now) : 0
  const indexes =
    phases.length > 0 ? phases.map((one) => one.selection.treeIndex) : [build.sets.activeTreeIndex]
  const stages = stagesFor(phases, at, enteredAt)
  const trees = indexes.map((index) => {
    const spec = treeIn(build, index)
    const [one, two] = [new Set(spec?.weaponSet1Nodes), new Set(spec?.weaponSet2Nodes)]
    return { all: new Set([...(spec?.nodes ?? []), ...one, ...two]), one, two }
  })
  return {
    ...points,
    setOf: (id) => {
      const tree = stages(id)
        .map((stage) => trees[stage])
        .find((one) => one?.all.has(id))
      const [one, two] = [tree?.one.has(id), tree?.two.has(id)]
      return points.byId.get(id)?.isOfAll ? 0 : one && two ? 'both' : one ? 1 : two ? 2 : 0
    }
  }
}
