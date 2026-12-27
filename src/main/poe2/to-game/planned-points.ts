import { attributeOfPoint, treeIn, type Poe2Build } from '../../../shared/poe2/build'
import type { PlannerClass, PlannerGameData } from '../build/planner-game-data'
import { inOrder, type PlannerPoint } from '../build/planner-points'
import type { PlannerAttribute } from '../build/planner-words'
import { staysOf, type LevelledStage } from './stage-levels'

export function pointsIn(
  build: Poe2Build,
  stages: readonly LevelledStage[],
  who: PlannerClass | null,
  game: PlannerGameData
): { points: readonly PlannerPoint[]; stringIds: ReadonlyMap<number, string>; left: number } {
  const byId = new Map([...game.nodes].map(([id, node]) => [node.id, { id, node }]))
  const lost = new Set<number>()
  const specs = stages.map(({ selection }) => treeIn(build, selection.treeIndex))
  /** By point and weapon set, the stages it is in. */
  const places = new Map<string, { node: number; set: 0 | 1 | 2; stages: Set<number> }>()
  for (const [index, spec] of specs.entries()) {
    if (!spec) {
      continue
    }
    const [first, second] = [new Set(spec.weaponSet1Nodes), new Set(spec.weaponSet2Nodes)]
    for (const node of new Set([...spec.nodes, ...first, ...second])) {
      const known = byId.get(node)?.node
      const isOwn =
        known?.ascendancy === null ||
        (known && who && [who.ascendancy, who.beginsAs].includes(known.ascendancy))
      if (game.starts.has(node)) {
        continue
      }
      if (!known || !isOwn) {
        lost.add(node)
        continue
      }
      const sets = ([1, 2] as const).filter((set) => (set === 1 ? first : second).has(node))
      for (const set of sets.length > 0 ? sets : ([0] as const)) {
        const place = places.get(`${node}:${set}`) ?? { node, set, stages: new Set() }
        place.stages.add(index)
        places.set(`${node}:${set}`, place)
      }
    }
  }
  const planned = build.source.kind === 'planner' ? build.source.plan.points : []
  const attributeOf = (node: number, index: number): PlannerAttribute | null => {
    const chosen = byId.get(node)?.node.isAttribute ? specs[index]?.attributeOverrides : undefined
    return attributeOfPoint(chosen, node)
  }
  const points = [...places.values()].flatMap(({ node, set, stages: at }) =>
    staysOf(stages, (index) => at.has(index) && (attributeOf(node, index) ?? true)).map(
      ({ from, to, first, last }): PlannerPoint => {
        const { links, isAttribute, ascendancy } = byId.get(node)!.node
        // The file the build came from may give each point its own level inside the stage.
        const own = planned.find(
          (point) =>
            point.node === node &&
            point.weaponSet === set &&
            point.from > from &&
            point.from <= (stages[first]?.to ?? from)
        )
        return {
          node,
          from: own?.from ?? from,
          to,
          weaponSet: set,
          ofAscendancy: ascendancy !== null,
          links,
          isAttribute,
          attribute: attributeOf(node, last)
        }
      }
    )
  )
  const starts = [...game.starts].flatMap(([start, names]) =>
    names.some((name) => [build.character.className, who?.ascendancy, who?.beginsAs].includes(name))
      ? [start]
      : []
  )
  return {
    points: inOrder(points, starts),
    stringIds: new Map([...byId].map(([node, { id }]) => [node, id])),
    left: lost.size
  }
}
