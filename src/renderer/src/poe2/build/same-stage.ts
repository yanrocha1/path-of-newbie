import type { Poe2Build } from '../../../../shared/poe2/build'
import { savedSelection, type BuildSelection } from '../../../../shared/poe2/build/build-view'

export const isStage = (one: BuildSelection, other: BuildSelection): boolean =>
  one.itemSetId === other.itemSetId &&
  one.weaponSet === other.weaponSet &&
  one.skillSetId === other.skillSetId &&
  one.treeIndex === other.treeIndex

/** The stage being looked at stays on the screen while the file still has it. A tree is known only by
 *  its place in the list, which changes when one before it is taken out: its name says which it is. */
export function sameStage(
  old: Poe2Build,
  seen: BuildSelection,
  { sets }: Poe2Build
): BuildSelection | null {
  const name = old.sets.trees[seen.treeIndex - 1]?.title
  const isNamed = (index: number): boolean => sets.trees[index - 1]?.title === name
  const treeIndex = isNamed(seen.treeIndex)
    ? seen.treeIndex
    : sets.trees.findIndex(({ title }) => title === name) + 1
  return !isStage(seen, savedSelection(old)) &&
    sets.items.some(({ id }) => id === seen.itemSetId) &&
    sets.skills.some(({ id }) => id === seen.skillSetId) &&
    isNamed(treeIndex)
    ? { ...seen, treeIndex }
    : null
}
