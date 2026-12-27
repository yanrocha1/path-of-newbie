import type { AtlasShownStep, AtlasTree } from '../../../../../shared/poe2/atlas'
import { changeAtlas, placePath, treeProgress } from '../atlas-progress'

/** What the person will have in a point: their own choice before the route's. */
export function optionOf(
  options: Readonly<Record<string, string>>,
  steps: readonly AtlasShownStep[],
  point: number
): string | null {
  return Object.hasOwn(options, point)
    ? (options[point] ?? null)
    : (steps.find((step) => step.point === point)?.option ?? null)
}

export function choose(tree: AtlasTree, point: number, option: string): void {
  changeAtlas(tree.id, { options: { ...treeProgress(tree.id).options, [point]: option } })
}

/** Marks a way; an option the person chose before placing its point stays. */
export function markWay(
  tree: AtlasTree,
  way: readonly number[],
  steps: readonly AtlasShownStep[]
): void {
  const { placed, options } = treeProgress(tree.id)
  if (Object.hasOwn(options, way.at(-1) ?? 0)) {
    changeAtlas(tree.id, { placed: [...placed, ...way] })
  } else {
    placePath(tree, way, steps)
  }
}
