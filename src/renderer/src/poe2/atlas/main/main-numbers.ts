import { pointsUsed, type AtlasTree } from '../../../../../shared/poe2/atlas'

/** Which point each one is for this person: the placed ones first, as they came, and then what the
 *  route still asks for. Whoever took them in another order goes on from their own count. */
export function mainNumbers(
  tree: AtlasTree,
  route: readonly number[],
  placed: readonly number[]
): { readonly numbers: ReadonlyMap<number, number>; readonly done: number } {
  const isPaid = (id: number): boolean => pointsUsed(tree, [id]) > 0
  // Also those outside the route: one that starts later goes on from them.
  const had = [...new Set(placed)].filter(isPaid)
  const all = [...new Set([...had, ...route.filter(isPaid)])]
  return { numbers: new Map(all.map((id, index) => [id, index + 1])), done: had.length }
}
