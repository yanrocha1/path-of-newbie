import { isBeside, setsOf, type Poe2PlannedPoint } from '../../../shared/poe2/build'
import type { PlannerFile, PlannerPassive } from './planner-file'
import type { PlannerGameData } from './planner-game-data'
import { attributeIn, type PlannerAttribute } from './planner-words'

export type PlannerPoint = Poe2PlannedPoint & {
  readonly attribute: PlannerAttribute | null
  readonly isAttribute: boolean
}

const levelsApart = (one: PlannerPassive, other: PlannerPassive): number =>
  Math.max(0, one.from - other.to, other.from - one.to)

/** The attribute each entry gives. One that does not say has that of the nearest levels that do, in its
 *  own set of weapons before any other; of two as near, the earlier. */
function attributesOf(
  passives: readonly PlannerPassive[],
  game: PlannerGameData
): (passive: PlannerPassive) => PlannerAttribute | null {
  const said = new Map<string, { passive: PlannerPassive; attribute: PlannerAttribute }[]>()
  for (const passive of passives) {
    const attribute = game.nodes.get(passive.id)?.isAttribute ? attributeIn(passive.note) : null
    if (attribute) {
      said.set(passive.id, [...(said.get(passive.id) ?? []), { passive, attribute }])
    }
  }
  return (one) => {
    const all = said.get(one.id) ?? []
    const isOfSet = ({ passive }: (typeof all)[number]): boolean =>
      passive.weaponSet === one.weaponSet
    const [nearest] = (all.some(isOfSet) ? all.filter(isOfSet) : all).toSorted(
      (a, b) =>
        Number(b.passive === one) - Number(a.passive === one) ||
        levelsApart(a.passive, one) - levelsApart(b.passive, one) ||
        a.passive.from - b.passive.from
    )
    return nearest?.attribute ?? null
  }
}

/** One entry per stay in the build: some sites repeat a point in every stage that keeps it. */
export function pointsOf(
  file: PlannerFile,
  game: PlannerGameData
): { points: PlannerPoint[]; unknown: number; starts: number[] } {
  const lost = new Set<string>()
  const starts = new Set<number>()
  const byPlace = new Map<string, PlannerPoint[]>()
  const ofAscendancies = new Set(
    [...game.nodes.values()].flatMap(({ id, ascendancy }) => (ascendancy === null ? [] : [id]))
  )
  const attributeOf = attributesOf(file.passives, game)
  for (const passive of file.passives.toSorted((a, b) => a.from - b.from)) {
    const node = game.nodes.get(passive.id)
    if (!node) {
      lost.add(passive.id)
      continue
    }
    if (game.starts.has(node.id)) {
      // Everybody has it from the beginning: it is no point to take.
      starts.add(node.id)
      continue
    }
    const key = `${node.id}:${passive.weaponSet}`
    const stays = byPlace.get(key) ?? []
    const last = stays.at(-1)
    const attribute = attributeOf(passive)
    // Another phase of the guide may ask another attribute of the same point.
    const isChanged =
      attribute !== null &&
      last?.attribute != null &&
      last.attribute !== attribute &&
      passive.from > last.to
    if (last && passive.from <= last.to + 1 && !isChanged) {
      stays[stays.length - 1] = {
        ...last,
        to: Math.max(last.to, passive.to),
        attribute: attribute ?? last.attribute
      }
    } else {
      const ofAscendancy = node.ascendancy !== null
      stays.push({
        node: node.id,
        from: passive.from,
        to: passive.to,
        weaponSet: passive.weaponSet,
        ofAscendancy,
        // A few ascendancies open a way into the tree, but the tree opens none into them.
        links: ofAscendancy ? node.links.filter((id) => ofAscendancies.has(id)) : node.links,
        isAttribute: node.isAttribute,
        attribute
      })
    }
    byPlace.set(key, stays)
  }
  return { points: [...byPlace.values()].flat(), unknown: lost.size, starts: [...starts] }
}

/** Points of one level come in the file in any order, so each goes after one it is linked to. */
export function inOrder(
  points: readonly PlannerPoint[],
  starts: readonly number[]
): PlannerPoint[] {
  const ordered: PlannerPoint[] = []
  for (const level of [...new Set(points.map(({ from }) => from))].toSorted((a, b) => a - b)) {
    const left = points.filter(({ from }) => from === level)
    const had = setsOf(ordered.filter(({ to }) => to >= level))
    starts.forEach((id) => had.set(id, 0))
    while (left.length > 0) {
      const near = left.findIndex((point) => isBeside(point, had))
      const [point] = left.splice(Math.max(0, near), 1)
      if (point) {
        setsOf([point], had)
        ordered.push(point)
      }
    }
  }
  return ordered
}

/** How many points no way from the beginning reaches, at any level. */
export function countApart(points: readonly PlannerPoint[], starts: readonly number[]): number {
  const had = new Map(starts.map((id): [number, 0] => [id, 0]))
  let left = points
  for (let before = -1; before !== left.length;) {
    before = left.length
    left = left.filter((point) => {
      const beside = isBeside(point, had)
      if (beside) {
        setsOf([point], had)
      }
      return !beside
    })
  }
  return new Set(left.map(({ node }) => node)).size
}
