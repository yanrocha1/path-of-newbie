import { leavingIn, wayThrough } from './set-order'
import type { SetPath } from './set-path'
import { placedAs, standing, unitsOf, type PointIn } from './weapon-sets'

/** What a click on a point takes: it, and the points that lead to it in a set that can hold them. */
export function takenWith(
  { ground, wanted, stage, steps }: SetPath,
  id: number,
  /** `named`: of `held`, those the game or the person named; the rest stand for a number typed. */
  {
    held,
    named,
    shown = []
  }: {
    readonly held: readonly number[]
    readonly named: readonly number[]
    /** The points of the stage they clicked on, which goes before any other. */
    readonly shown?: readonly number[]
  }
): readonly number[] {
  const trees = [...wanted.slice(stage), ...wanted.slice(0, stage).toReversed()]
  const isHeld = new Set(held)
  const isIt = (one: PointIn): boolean => one.id === id
  /** Whether all of these would hang from the beginning, in each set they are of. */
  const stand = (has: readonly number[], way: readonly number[]): boolean => {
    const loose = standing(
      ground.tree,
      placedAs(ground.tree, [...has, ...way], trees),
      ground.starts
    ).loose
    return !loose.some((one) => way.includes(one.id))
  }
  const find = (has: readonly number[], through: readonly PointIn[]): readonly number[] | null => {
    const placed = placedAs(ground.tree, has, trees)
    const short = wayThrough(ground, placed, through, isIt)?.map((one) => one.id)
    if (short && stand(has, short)) {
      return short
    }
    // One put in each set may be reached by a side of its own in each: all of them, less what is not needed.
    let way = [...new Set(through.map((one) => one.id))]
    if (!way.includes(id) || !stand(has, way)) {
      return null
    }
    for (const one of way.toReversed()) {
      const less = way.filter((other) => other !== one)
      way = one !== id && stand(has, less) ? less : way
    }
    return way
  }
  const at = steps.findIndex(({ put: some }) => some.some(isIt))
  const ways = [
    unitsOf(placedAs(ground.tree, shown, trees)),
    steps.slice(0, at + 1).flatMap((step) => step.put),
    ...trees.map((all) => unitsOf(all))
  ].map((all) => all.filter((one) => !isHeld.has(one.id)))
  const next = isHeld.has(id)
    ? [id]
    : (ways.reduce<readonly number[] | null>((way, all) => way ?? find(held, all), null) ?? [id])
  const isNamed = new Set(named)
  const supposed = held.filter((one) => !isNamed.has(one))
  return supposed.length > 0
    ? (find(named, unitsOf(placedAs(ground.tree, [...supposed, ...next], trees))) ?? next)
    : next
}

/** What goes with a point let go: it first, and what only it was holding in a set. */
export function letGoWith(
  { ground, wanted, stage }: SetPath,
  id: number,
  held: readonly number[]
): readonly number[] {
  const trees = [...wanted.slice(stage), ...wanted.slice(0, stage).toReversed()]
  const gone = leavingIn(ground, placedAs(ground.tree, held, trees), id)
  return [id, ...gone.filter((one) => one !== id)]
}
