import { pointsUsed, type AtlasTree } from '../../../../../shared/poe2/atlas'

/** Which point each one is for this person: the placed ones first, as they came, and then what the
 *  route still asks for. Whoever took them in another order goes on from their own count. */
export function mainNumbers(
  tree: AtlasTree,
  route: readonly number[],
  placed: readonly number[]
): { readonly numbers: ReadonlyMap<number, number>; readonly done: number } {
  const paid = new Set(route.filter((id) => pointsUsed(tree, [id]) > 0))
  const had = [...new Set(placed)].filter((id) => paid.has(id))
  const all = [...new Set([...had, ...paid])]
  return { numbers: new Map(all.map((id, index) => [id, index + 1])), done: had.length }
}
