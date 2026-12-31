import type { Poe2Build } from '../../../shared/poe2/build'
import {
  savedSelection,
  saidLevel,
  treeIn,
  type BuildSelection
} from '../../../shared/poe2/build/build-view'
import { phaseShown, phasesOf } from '../../../shared/poe2/build/phases'
import type { Poe2PhaseSelection } from '../../../shared/poe2/engine'
import { mostPointsAt } from '../../../shared/poe2/live/level-points'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'

/** The points of the levels that the tree of the file has taken. */
export function spentIn(build: Poe2Build, tree: Poe2CompactTree | null): number | null {
  const spec = treeIn(build, build.sets.activeTreeIndex)
  if (!spec || !tree) {
    return null
  }
  const isSpent = (id: number): boolean => {
    const node = tree.nodes[String(id)]
    return !node || (!node.ascendancy && node.kind !== 'class-start')
  }
  const inOneSet = new Set([...spec.weaponSet1Nodes, ...spec.weaponSet2Nodes])
  const inBoth = spec.nodes.filter((id) => !inOneSet.has(id) && isSpent(id)).length
  return inBoth + Math.max(spec.weaponSet1Nodes.length, spec.weaponSet2Nodes.length)
}

/** The level the pieces of this stage are for: where it begins, and the one of the whole build when
 *  the file has no stages that say it. */
export const levelOfPieces = (
  build: Poe2Build,
  stage: Poe2PhaseSelection,
  tree: Poe2CompactTree | null
): number =>
  phasesOf(build).find(({ selection }) => isAt(selection, stage))?.level ?? levelOfTree(build, tree)

/** One of the planner says no level, and the one the app keeps for it is nobody's: then it is the first
 *  that may have all its points. */
export function levelOfTree(build: Poe2Build, tree: Poe2CompactTree | null): number {
  const said = saidLevel(build)
  const spent = said === null ? spentIn(build, tree) : null
  return said ?? (spent === null ? build.character.level : Math.max(1, spent - mostPointsAt(1) + 1))
}

/** The level the small steps are for: they change the last tree and gems of the file, never those of an
 *  earlier stage. Who is in that stage already goes by where it begins, as with the pieces: its whole
 *  tree only fits at its end. Null for who is in an earlier one, unless the file itself says its level:
 *  its last stage may have a name without one. */
export function levelOfSteps(
  build: Poe2Build,
  stage: Poe2PhaseSelection,
  tree: Poe2CompactTree | null
): number | null {
  const { activeTreeIndex, activeSkillSetId } = build.sets
  const isOfOther = stage.spec !== activeTreeIndex || String(stage.skillSet) !== activeSkillSetId
  return !isOfOther
    ? levelOfPieces(build, stage, tree)
    : isPast(build, stage)
      ? null
      : saidLevel(build)
}

/** The person is in a stage after the one the file was saved with. */
function isPast(build: Poe2Build, stage: Poe2PhaseSelection): boolean {
  const phases = phasesOf(build)
  const saved = phaseShown(phases, savedSelection(build))
  return (
    saved !== null && phases.findIndex((one) => isAt(one.selection, stage)) > phases.indexOf(saved)
  )
}

const isAt = (one: BuildSelection, { spec, skillSet, itemSet }: Poe2PhaseSelection): boolean =>
  one.treeIndex === spec && one.skillSetId === String(skillSet) && one.itemSetId === String(itemSet)
