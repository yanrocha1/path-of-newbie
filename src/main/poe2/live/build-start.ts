import type { Poe2Build } from '../../../shared/poe2/build'
import { classNameId, type ClassNameId } from '../../../shared/poe2/class-names'
import { baseClassOf } from '../../../shared/poe2/live/game-class-names'
import { mostPointsAt } from '../../../shared/poe2/live/level-points'
import { LIVE_TREE_VERSION, type PassivePoints } from './passive-points'
import type { RebuiltCharacter } from './rebuilt'

/** The stage of the build nearest to a character whose first points the log does not tell. It is only
 *  where to begin: who shows it says that it came from the build. */
export function pointsFromBuild(
  build: Poe2Build | null,
  points: PassivePoints,
  character: { readonly className: ClassNameId | null; readonly level: number | null }
): readonly number[] | null {
  const { className, level } = character
  const startOf = (id: ClassNameId | null): number | undefined =>
    id ? points.startOf.get(baseClassOf(id)) : undefined
  const start = startOf(className)
  const starts = new Set(points.startOf.values())
  const saved = startOf(classNameId(build?.character.className))
  const stages = (build?.sets.trees ?? [])
    .filter(({ treeVersion, nodes }) => treeVersion === LIVE_TREE_VERSION && nodes.length > 0)
    .map((tree) => ({
      isShown: tree.index === build?.sets.activeTreeIndex,
      isOfClass:
        start === undefined || start === (tree.nodes.find((id) => starts.has(id)) ?? saved),
      taken: [...new Set([...tree.nodes, ...tree.weaponSet1Nodes, ...tree.weaponSet2Nodes])]
    }))
    .filter(({ isOfClass }) => isOfClass)
  const isSpent = (id: number): boolean =>
    !starts.has(id) && points.byId.get(id)?.isAscendancyStart !== true
  const far = ({ taken }: { taken: readonly number[] }): number =>
    level === null
      ? 0
      : Math.abs(
          taken.filter((id) => !starts.has(id) && !points.byId.get(id)?.ascendancy).length -
            mostPointsAt(level)
        )
  stages.sort((a, b) => far(a) - far(b) || Number(b.isShown) - Number(a.isShown))
  return stages[0]?.taken.filter(isSpent) ?? null
}

/** Without the points of the build that do not fit: the farthest from where the class begins go first,
 *  so that the rest still hangs together. Those the game told stay, and the way to them goes last. */
function fitting(
  begun: readonly number[],
  told: ReadonlySet<number>,
  start: number | undefined,
  points: PassivePoints,
  most: number
): readonly number[] {
  const inTree = begun.filter((id) => !points.byId.get(id)?.ascendancy)
  const extra = inTree.length - most
  if (extra <= 0) {
    return begun
  }
  const has = new Set(inTree)
  // From the class's beginning outwards; without knowing it, in the order of the build.
  const from = new Map<number, number | null>()
  const reached: number[] = start === undefined ? [] : [start]
  for (const id of reached) {
    for (const near of points.byId.get(id)?.near ?? []) {
      if (has.has(near) && !from.has(near)) {
        from.set(near, id)
        reached.push(near)
      }
    }
  }
  const wayToTold = new Set<number>()
  for (const id of told) {
    for (let at = from.get(id) ?? null; at !== null; at = from.get(at) ?? null) {
      wayToTold.add(at)
    }
  }
  const outwards = [...from.keys(), ...inTree.filter((id) => !from.has(id))]
  const leaving = outwards.toReversed().filter((id) => !told.has(id))
  const out = new Set(
    [
      ...leaving.filter((id) => !wayToTold.has(id)),
      ...leaving.filter((id) => wayToTold.has(id))
    ].slice(0, extra)
  )
  return begun.filter((id) => !out.has(id))
}

/** What a character whose first points are not told has, beginning from the build: never more than
 *  their level allows, nor than the person said. */
export function takenFrom(
  build: Poe2Build | null,
  points: PassivePoints,
  character: RebuiltCharacter,
  said: number | null
): readonly number[] | null {
  const begun = pointsFromBuild(build, points, character)
  const gone = new Set(character.gone)
  if (!begun) {
    return null
  }
  const all = [...new Set([...begun, ...character.taken])].filter((id) => !gone.has(id))
  const { className, level } = character
  const most = said ?? (level === null ? Infinity : mostPointsAt(level))
  const start = className ? points.startOf.get(baseClassOf(className)) : undefined
  return fitting(all, new Set(character.taken), start, points, most)
}
