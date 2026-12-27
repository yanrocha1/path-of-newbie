import { pointsUsed, type AtlasTree } from '../../../../shared/poe2/atlas'

// A person counts points, and the game gives some for nothing: those have no number and are in no count.

/** Which point of the route each one is, from 1. */
export function pointNumbers(
  tree: AtlasTree,
  steps: readonly number[]
): ReadonlyMap<number, number> {
  const paid = steps.filter((id) => pointsUsed(tree, [id]) > 0)
  return new Map(paid.map((id, index) => [id, index + 1]))
}

/** How many points the route still asks for. */
export function pointsLeft(
  tree: AtlasTree,
  steps: readonly number[],
  placed: readonly number[]
): number {
  const has = new Set(placed)
  return pointsUsed(
    tree,
    steps.filter((id) => !has.has(id))
  )
}
