import { pointsUsed, type AtlasTree } from '../../../../shared/poe2/atlas'

// A person counts points, and the game gives some for nothing: those are in no count.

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
