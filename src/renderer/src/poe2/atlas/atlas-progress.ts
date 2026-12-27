import { useMemo } from 'react'
import {
  planName,
  pointsUsed,
  textWithin,
  type AtlasGraph,
  type AtlasPlan,
  type AtlasTree
} from '../../../../shared/poe2/atlas'
import type { AtlasDraft } from './atlas-draft'
import { EMPTY_TREE, KEPT_CHANGES, type AtlasProgress, type TreeState } from './atlas-saved'
import { useAppWords, useRecommended, withRecommended } from './atlas-recommended'
import { changeKept, currentAtlas, useCurrentAtlas } from './atlas-store'
import type { KeptAtlas } from './atlas-whose'

export type { AtlasProgress } from './atlas-saved'

/** What the person follows in the tree of an Atlas. */
export const ofTree = (atlas: KeptAtlas, tree: string): TreeState =>
  withRecommended(
    atlas,
    tree,
    // A tree is named by the data file, so "constructor" must not find anything.
    (Object.hasOwn(atlas.trees, tree) ? atlas.trees[tree] : undefined) ?? EMPTY_TREE
  )

export function useTreeProgress(tree: string): TreeState {
  // The data may arrive after the points.
  useRecommended()
  const say = useAppWords()
  const state = ofTree(useCurrentAtlas(), tree)
  const kept = state.plan
  const plan = useMemo(
    () =>
      kept?.origin === 'build'
        ? {
            ...kept,
            name: say(kept.name),
            parts: kept.parts.map((part) => ({
              ...part,
              steps: part.steps.map((step) =>
                step.reason ? { ...step, reason: say(step.reason) } : step
              )
            }))
          }
        : kept,
    [kept, say]
  )
  return { ...state, plan }
}

export function treeProgress(tree: string): TreeState {
  return ofTree(currentAtlas(), tree)
}

function keep(tree: string, next: TreeState): void {
  changeKept((atlas) => ({ ...atlas, trees: { ...atlas.trees, [tree]: next } }))
}

/** Every change goes through here, so every change can be undone. */
export function changeAtlas(tree: string, patch: Partial<AtlasProgress>): void {
  const { past, ...now } = treeProgress(tree)
  const before: Partial<AtlasProgress> = {
    ...('placed' in patch ? { placed: now.placed } : {}),
    ...('options' in patch ? { options: now.options } : {}),
    ...('passed' in patch ? { passed: now.passed } : {}),
    ...('plan' in patch ? { plan: now.plan } : {})
  }
  keep(tree, { ...now, ...patch, past: [...past, before].slice(-KEPT_CHANGES) })
}

export function undoAtlas(tree: string): void {
  const now = treeProgress(tree)
  const before = now.past.at(-1)
  if (before) {
    keep(tree, { ...now, ...before, past: now.past.slice(0, -1) })
  }
}

type ShownStep = {
  readonly point: number
  readonly option: string | null
  readonly gate: string | null
}

/** The first point of a way whose question was not answered yet: nothing past it is marked before. */
export function askedOnWay<T extends Pick<ShownStep, 'point' | 'gate'>>(
  path: readonly number[],
  steps: readonly T[],
  passed: readonly number[]
): T | undefined {
  return path
    .filter((point) => !passed.includes(point))
    .flatMap((point) => steps.find((step) => step.point === point) ?? [])
    .find(({ gate }) => gate !== null)
}

/**
 * Marks the points of a way. Only the last one takes the option its step chose, as only that one is
 * on the screen; the plan then asks for the options of the others. One the file no longer has is not
 * on the screen either, so it is not marked.
 */
export function placePath(
  tree: AtlasGraph,
  path: readonly number[],
  steps: readonly Pick<ShownStep, 'point' | 'option'>[]
): void {
  const { placed, options } = treeProgress(tree.id)
  const last = steps.find(({ point }) => point === path.at(-1))
  const { point, option } = last ?? { point: 0, option: null }
  const isShown = tree.nodes[String(point)]?.options.some(({ id }) => id === option) === true
  changeAtlas(tree.id, {
    placed: [...placed, ...path],
    ...(option !== null && isShown ? { options: { ...options, [point]: option } } : {})
  })
}

export function hasPointsFor(tree: AtlasTree, ids: readonly number[]): boolean {
  return pointsUsed(tree, ids) <= tree.points
}

/** What the person moved on the map, keeping the words of the parts that stay. */
export function editedPlan(
  tree: string,
  plan: AtlasPlan | null,
  made: Pick<AtlasDraft, 'name' | 'steps'>,
  spoilers: boolean
): AtlasPlan {
  const wanted = new Set(made.steps)
  const parts = (plan?.parts ?? [])
    .map((part) => ({ ...part, steps: part.steps.filter(({ point }) => wanted.has(point)) }))
    .filter(({ steps }) => steps.length > 0)
  const had = new Set(parts.flatMap(({ steps }) => steps.map(({ point }) => point)))
  const added = made.steps.filter((point) => !had.has(point)).map((point) => ({ point }))
  const last = parts.at(-1)
  // A part with only steps is the person's own, and takes the new ones too.
  const plain = last && Object.keys(last).length === 1 ? last : null
  const own = { steps: [...(plain?.steps ?? []), ...added] }
  const name = made.name && { ...made.name, text: planName(made.name.text) }
  // A name kept from somebody else's plan is still theirs, and hides with the spoilers.
  const kept = plan && (!name || name.text === textWithin(plan.name, spoilers)) ? plan : null
  return {
    tree,
    name: kept?.name ?? name ?? { text: '', safe: true },
    origin: kept?.origin ?? 'own',
    parts: added.length === 0 ? parts : [...(plain ? parts.slice(0, -1) : parts), own]
  }
}
