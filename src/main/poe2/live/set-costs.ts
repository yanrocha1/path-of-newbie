import { treeIn, type Poe2Build } from '../../../shared/poe2/build'
import { phaseAtLevel, phasesOf } from '../../../shared/poe2/build/phases'
import { buildHasSets } from '../../../shared/poe2/live/weapon-sets'
import type { PassivePoints } from './passive-points'

/** The same points, knowing in which set of weapons the build wants each: one in each set costs a single
 *  point of the levels, and the log never says which set it was. */
export function withSets(
  points: PassivePoints,
  build: Poe2Build | null,
  level: number | null
): PassivePoints {
  if (!build || !buildHasSets(build)) {
    return points
  }
  const phases = phasesOf(build)
  const now = level === null ? null : phaseAtLevel(phases, level)
  const at = now ? phases.indexOf(now) : 0
  const near = [...phases.slice(at), ...phases.slice(0, at).toReversed()]
  const indexes =
    near.length > 0 ? near.map((one) => one.selection.treeIndex) : [build.sets.activeTreeIndex]
  const trees = indexes.flatMap((index) => {
    const spec = treeIn(build, index)
    return spec
      ? [
          {
            all: new Set([...spec.nodes, ...spec.weaponSet1Nodes, ...spec.weaponSet2Nodes]),
            one: new Set(spec.weaponSet1Nodes),
            two: new Set(spec.weaponSet2Nodes)
          }
        ]
      : []
  })
  return {
    ...points,
    setOf: (id) => {
      const tree = trees.find(({ all }) => all.has(id))
      const [one, two] = [tree?.one.has(id), tree?.two.has(id)]
      return points.byId.get(id)?.isOfAll ? 0 : one && two ? 'both' : one ? 1 : two ? 2 : 0
    }
  }
}
