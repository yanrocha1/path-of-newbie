import type { Poe2TreeModel } from '../engine/build-plan'
import { TreeBoard, type TreeBoardOptions } from './tree-board'
import type { TreeSearchOptions } from './tree-search'
import { copyState, type TreePlan, type TreeState } from './tree-state'

const PATHS_EACH = 6
const PATHS_NEXT = 2
/** Of all the branches, only the ones worth least are tried two by two. */
const BRANCHES_PAIRED = 24
const TREES_BETWEEN_PAUSES = 25
const EVENLY = (): number => 1

export type NearOptions = TreeBoardOptions &
  Pick<TreeSearchOptions, 'sparePoints'> & {
    /** How many branches go back at once. */
    readonly branches: 1 | 2
    readonly most: number
  }

/** Every tree one or two branches away, with their points spent elsewhere. The best by the sums come
 *  first, but these are few enough for PoB2 to measure. It stops at every pause so whoever runs it
 *  can do something else in between. */
export function* treesNear(
  model: Poe2TreeModel,
  plan: TreePlan,
  { sparePoints, branches, most, ...options }: NearOptions
): Generator<void, readonly TreePlan[]> {
  const board = new TreeBoard(model, plan, { ...options, oneAtATime: true })
  const budget = board.budget(sparePoints)
  const found = new Map<string, { readonly tree: TreePlan; readonly score: number }>()
  let looked = 0
  const offer = (state: TreeState): void => {
    const tree = state.used <= budget ? board.planOf(state, budget) : null
    if (tree) {
      found.set(JSON.stringify(tree), { tree, score: board.scoreOf(state) })
    }
  }
  function* spend(state: TreeState, count: number): Generator<void> {
    offer(state)
    looked += 1
    if (looked % TREES_BETWEEN_PAUSES === 0) {
      yield
    }
    const points = budget - state.used
    if (points <= 0) {
      return
    }
    for (const bold of count === PATHS_EACH ? [false, true] : [false]) {
      for (const path of board.pathsOut(state, { points, most: count, luck: EVENLY, bold })) {
        const next = copyState(state)
        board.take(next, path)
        yield* spend(next, PATHS_NEXT)
      }
    }
  }
  const without = (state: TreeState, node: number): TreeState | null => {
    const next = copyState(state)
    return next.isIn[node] && board.cut(next, node) ? next : null
  }
  const movable = board.movable(board.start)
  if (branches === 1) {
    yield* spend(board.start, PATHS_EACH)
    for (const node of movable) {
      const state = without(board.start, node)
      if (state) {
        yield* spend(state, PATHS_EACH)
      }
    }
  } else {
    const today = board.scoreOf(board.start)
    const cheapest = movable
      .flatMap((node) => {
        const state = without(board.start, node)
        const freed = state ? board.start.used - state.used : 0
        return state && freed > 0
          ? [{ node, state, cost: (today - board.scoreOf(state)) / freed }]
          : []
      })
      .toSorted((a, b) => a.cost - b.cost)
      .slice(0, BRANCHES_PAIRED)
    for (const [at, { state }] of cheapest.entries()) {
      for (const { node } of cheapest.slice(at + 1)) {
        const both = without(state, node)
        if (both) {
          yield* spend(both, PATHS_NEXT)
        }
      }
    }
  }
  return [...found.values()]
    .toSorted((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ tree }) => tree)
}
