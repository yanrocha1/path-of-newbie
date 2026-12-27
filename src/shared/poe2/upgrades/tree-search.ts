import type { Poe2TreeModel } from '../engine/build-plan'
import { TreeBoard, type TreeBoardOptions } from './tree-board'
import { copyState, type TreePlan, type TreeState } from './tree-state'

export type TreeSearchOptions = TreeBoardOptions & {
  /** Points the build may use on top of today's. */
  readonly sparePoints: number
  readonly seed: number
  readonly steps: number
  /** How many different trees to hand over: PoB2 has the last word on each. */
  readonly keep: number
}

const FIRST_HEAT = 0.008
const LAST_HEAT = 0.0005
/** The search cools down this many times, by turns from today's tree and from the best so far. */
const LEGS = 10
const MOST_BRANCHES_OUT = 3
const PATHS_TRIED = 6
const ONLY_ATTRIBUTES = 0.15
const BOLD = 0.3
const STEPS_BETWEEN_PAUSES = 25

/** The same seed gives the same search, so the person gets the same answer twice. */
function randomFrom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** The best different trees so far. */
class Podium {
  private found = new Map<string, { readonly score: number; readonly state: TreeState }>()
  private least: number

  constructor(
    private readonly size: number,
    private readonly today: number
  ) {
    this.least = today
  }

  offer(state: TreeState, score: number): void {
    if (score <= this.least) {
      return
    }
    const key = `${state.isIn.join('')}|${state.choice.join('')}`
    if (this.found.has(key)) {
      return
    }
    this.found.set(key, { score, state })
    if (this.found.size > this.size) {
      this.found = new Map(
        [...this.found].toSorted(([, a], [, b]) => b.score - a.score).slice(0, this.size)
      )
    }
    if (this.found.size === this.size) {
      this.least = Math.max(
        this.today,
        Math.min(...[...this.found.values()].map((one) => one.score))
      )
    }
  }

  states(): readonly TreeState[] {
    return [...this.found.values()].toSorted((a, b) => b.score - a.score).map(({ state }) => state)
  }
}

/** Takes a path that must stay, whatever it costs, and gives back what is worth least until the tree
 *  fits in the points there are. It looks for nothing better. Null when nothing else may come out. */
export function takePath(
  model: Poe2TreeModel,
  plan: TreePlan,
  path: readonly number[],
  { sparePoints, ...options }: TreeBoardOptions & Pick<TreeSearchOptions, 'sparePoints'>
): TreePlan | null {
  const nodes = model.nodes.map((node) => ({ ...node, free: node.free && node.id !== path.at(-1) }))
  const board = new TreeBoard({ ...model, nodes }, plan, options)
  const budget = board.budget(sparePoints)
  const state = board.settled(budget, path)
  return state && board.planOf(state, budget)
}

/** Gives points back at random and spends them where they are worth most, over and over. It stops
 *  at every pause so whoever runs it can do something else in between. */
export function* searchTree(
  model: Poe2TreeModel,
  plan: TreePlan,
  options: TreeSearchOptions
): Generator<void, readonly TreePlan[]> {
  const board = new TreeBoard(model, plan, options)
  const random = randomFrom(options.seed)
  const luck = (): number => 0.6 + 0.8 * random()
  const budget = board.budget(options.sparePoints)
  const oneOf = (list: readonly number[]): number | undefined =>
    list[Math.floor(random() * list.length)]

  const giveBack = (state: TreeState, branches: number): void => {
    const movable = board.movable(state)
    let left = branches
    for (let tries = 0; tries < 3 * MOST_BRANCHES_OUT && left > 0; tries += 1) {
      const node = oneOf(movable)
      if (node !== undefined && state.isIn[node] && board.cut(state, node)) {
        left -= 1
      }
    }
  }

  /** One path at a time, always the one that improves the whole tree most for each point. */
  const spend = (state: TreeState): TreeState => {
    let current = state
    while (current.used < budget) {
      const before = board.scoreOf(current)
      let next: TreeState | null = null
      let best = 0
      const choice = { points: budget - current.used, most: PATHS_TRIED, luck }
      for (const path of board.pathsOut(current, choice)) {
        const tried = copyState(current)
        board.take(tried, path)
        const rate = (board.scoreOf(tried) - before) / path.length
        if (rate > best) {
          best = rate
          next = tried
        }
      }
      if (!next) {
        return current
      }
      current = next
    }
    return current
  }

  const rechoose = (state: TreeState): void => {
    const node = oneOf(board.movable(state).filter((at) => board.sums.hasChoice(at)))
    if (node !== undefined) {
      board.flip(state, node, true, Math.floor(random() * 3))
    }
  }

  const first = board.settled(budget)
  if (!first) {
    return []
  }
  const today = board.scoreOf(first)
  // A plan that uses more points than there are is not an answer, so any tree that fits beats it.
  const podium = new Podium(options.keep, board.start.used > budget ? -Infinity : today)
  podium.offer(first, today)
  let current = first
  let score = today
  let best = current
  let bestScore = score
  const legSteps = Math.ceil(options.steps / LEGS)
  for (let step = 0; step < options.steps; step += 1) {
    if (step % legSteps === 0) {
      const fresh = (step / legSteps) % 2 === 0
      current = fresh ? first : best
      score = fresh ? today : bestScore
    }
    const heat = FIRST_HEAT * (LAST_HEAT / FIRST_HEAT) ** ((step % legSteps) / legSteps)
    const tried = copyState(current)
    if (random() < ONLY_ATTRIBUTES) {
      rechoose(tried)
    } else {
      giveBack(tried, Math.floor(random() * (MOST_BRANCHES_OUT + 1)))
      if (random() < BOLD) {
        const choice = { points: budget - tried.used, most: 1, luck, bold: true }
        board.pathsOut(tried, choice).forEach((path) => board.take(tried, path))
      }
    }
    const next = spend(tried)
    const nextScore = board.scoreOf(next)
    podium.offer(next, nextScore)
    if (nextScore > bestScore) {
      best = next
      bestScore = nextScore
    }
    if (nextScore >= score || random() < Math.exp((nextScore - score) / heat)) {
      current = next
      score = nextScore
    }
    if (step % STEPS_BETWEEN_PAUSES === 0) {
      yield
    }
  }
  return podium.states().flatMap((state) => board.planOf(state, budget) ?? [])
}
