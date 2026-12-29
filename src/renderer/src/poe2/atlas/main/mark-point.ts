import { pointsUsed, type AtlasShownStep, type AtlasTree } from '../../../../../shared/poe2/atlas'
import { RECOMMENDED_CHOICES } from '../../../../../shared/poe2/atlas-tools/recommended-order'
import { changeAtlas, placePath, treeProgress } from '../atlas-progress'

/** The points that cost one: of these, or of the whole tree. */
export const paidPoints = (
  tree: AtlasTree,
  ids: readonly number[] = Object.keys(tree.nodes).map(Number)
): readonly number[] => ids.filter((id) => pointsUsed(tree, [id]) > 0)

export const isWholeTree = (now: { tree: AtlasTree; placed: readonly number[] }): boolean =>
  paidPoints(now.tree).every((id) => now.placed.includes(id))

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

/** The route's reason, and its second suggestion apart. The text brings both together when it is the
 *  one of the app's own list. */
export function reasonsOf({ point, reason }: AtlasShownStep): {
  readonly why: string | null
  readonly strong?: { readonly pick: number; readonly why: string }
} {
  const choice = Object.hasOwn(RECOMMENDED_CHOICES, point) ? RECOMMENDED_CHOICES[point] : undefined
  for (const language of ['pt', 'en'] as const) {
    const why = choice?.why[language]
    if (choice?.strong && why && reason?.startsWith(`${why} `)) {
      return { why, strong: { pick: choice.strong.pick, why: choice.strong.why[language] } }
    }
  }
  return { why: reason || null }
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
