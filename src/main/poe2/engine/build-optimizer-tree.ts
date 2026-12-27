import type {
  Poe2BuildPlan,
  Poe2MeasuredPlan,
  Poe2OptimizeOptions,
  Poe2TreeModel
} from '../../../shared/poe2/engine'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import {
  losesNothing,
  searchTree,
  takePath,
  treesNear,
  type TreePlan
} from '../../../shared/poe2/upgrades'
import { closeMargins, shortBy } from './build-optimizer-margins'
import type { MeasurePlans } from './build-optimizer-prune'
import { treeModel, type SendToEngine } from './pob-engine-readings'

export const WORTH_ANOTHER_ROUND = 0.003
const TREE_STEPS = 4000
/** Searches around one reading: how much each step away costs, and how many trees each one hands
 *  over. The first ones start near and far, since trees the sums call equal may be worth very
 *  different things to PoB2. */
const FIRST_SEARCHES = { stepCosts: [0, 0, 0.003, 0.003, 0.008, 0.008], keep: 2 }
const NEXT_SEARCHES = { stepCosts: [0, 0.002], keep: 10 }
const MOST_SWAPS = 8
const TREES_NEAR = 250
/** What is measured counts even if the time ends before the rest. */
const TREES_AT_ONCE = 50
const WORTH_A_SWAP = 0.0005

/** The tree with the way to a jewel socket in it, paid for with the points worth least. */
export type OpenSocket = (path: readonly number[], today?: boolean) => TreePlan | null

type Judge = {
  readonly measure: MeasurePlans
  readonly net: (plan: Poe2MeasuredPlan) => number
  readonly accept: (plans: readonly (Poe2MeasuredPlan | null)[]) => void
  /** Lets the app do something else in the middle of the sums. */
  readonly pause: () => Promise<void>
}

/** The search for the best tree around a plan. */
export class TreeChoice {
  /** Still around the tree of the file. */
  private firstModel: Poe2TreeModel | null = null
  /** A climb may end at a tree PoB2 refused, so the best one still deserves its own. */
  private readonly searched = new Set<string>()
  private readonly models = new Map<string, Poe2TreeModel>()

  constructor(
    private readonly send: SendToEngine,
    private readonly options: Pick<Poe2OptimizeOptions, 'goal' | 'sparePoints'>,
    private readonly judge: Judge
  ) {}

  /** The reading has to be around this very plan: another one lets the sockets of its jewels go. */
  async socketOpener(plan: Poe2BuildPlan): Promise<OpenSocket> {
    const { goal, sparePoints = 0 } = this.options
    const around = await this.read(plan)
    return (path, today = false) => {
      const near = today ? this.firstModel : around
      const from = today ? UNCHANGED_PLAN : plan
      return near && takePath(near, from, path, { goal, sparePoints, margins: closeMargins(near) })
    }
  }

  hasSearched(plan: Poe2BuildPlan): boolean {
    return this.searched.has(JSON.stringify(plan))
  }

  async read(plan: Poe2BuildPlan): Promise<Poe2TreeModel | null> {
    const key = JSON.stringify(plan)
    const model = this.models.get(key) ?? (await treeModel(plan)(this.send))
    if (model) {
      this.models.set(key, model)
    }
    this.firstModel ??= model
    return model
  }

  /** The sums are only right near where they were read: when PoB2 refuses a tree they liked, they are
   *  read again around it, to mend it from there. Returns the best tree it measured, if any. */
  async climb(
    start: Poe2BuildPlan,
    near: Poe2TreeModel | null,
    most: number
  ): Promise<Poe2MeasuredPlan | null> {
    const { measure, net, accept } = this.judge
    let from = start
    let around = near
    let last = -Infinity
    let best: Poe2MeasuredPlan | null = null
    for (let tries = 0; around && tries < most; tries += 1) {
      const base = from
      this.searched.add(JSON.stringify(base))
      const trees = await this.searchTrees(around, base)
      const results = await measure(trees.map((tree) => ({ ...base, ...tree })))
      accept(results)
      for (const one of results) {
        const safer = one && Number(losesNothing(one)) - Number(best !== null && losesNothing(best))
        if (one && (!best || (safer || net(one) - net(best)) > 0)) {
          best = one
        }
      }
      const { before } = around
      const promise = (one: Poe2MeasuredPlan): number => net(one) - shortBy(one, before)
      const next = results
        .flatMap((one) => (one ? [one] : []))
        .toSorted((a, b) => promise(b) - promise(a))[0]
      if (!next || promise(next) - last < WORTH_ANOTHER_ROUND || tries + 1 === most) {
        return best
      }
      last = promise(next)
      from = next.plan
      around = await this.read(from)
    }
    return best
  }

  /** Swaps one branch at a time, and two when one is not enough, all of them measured. It mends what
   *  the sums get wrong: passives that are worth less together than alone. */
  async swap(start: Poe2MeasuredPlan): Promise<Poe2MeasuredPlan> {
    const { measure, net, accept } = this.judge
    const { goal, sparePoints = 0 } = this.options
    let best = start
    for (let swaps = 0; swaps < MOST_SWAPS; swaps += 1) {
      const from = best
      const model = await this.read(from.plan)
      if (!model) {
        return best
      }
      for (const branches of [1, 2] as const) {
        const options = { goal, sparePoints, margins: closeMargins(model), branches }
        const near = await this.finish(
          treesNear(model, from.plan, { ...options, most: TREES_NEAR })
        )
        for (let at = 0; at < near.length; at += TREES_AT_ONCE) {
          const some = near.slice(at, at + TREES_AT_ONCE)
          for (const one of await measure(some.map((tree) => ({ ...from.plan, ...tree })))) {
            if (one && losesNothing(one) && net(one) > net(best) + WORTH_A_SWAP) {
              best = one
            }
          }
          accept([best])
        }
        if (best !== from) {
          break
        }
      }
      if (best === from) {
        return best
      }
    }
    return best
  }

  private async searchTrees(
    model: Poe2TreeModel,
    from: Poe2BuildPlan
  ): Promise<readonly TreePlan[]> {
    const { goal, sparePoints = 0 } = this.options
    const { stepCosts, keep } = model === this.firstModel ? FIRST_SEARCHES : NEXT_SEARCHES
    const found = new Map<string, TreePlan>()
    for (const [seed, stepCost] of stepCosts.entries()) {
      const search = searchTree(model, from, {
        goal,
        sparePoints,
        seed,
        steps: TREE_STEPS,
        keep,
        margins: closeMargins(model),
        stepCost
      })
      const trees = await this.finish(search)
      trees.forEach((tree) => found.set(JSON.stringify(tree), tree))
    }
    return [...found.values()]
  }

  private async finish<T>(search: Generator<void, T>): Promise<T> {
    let step = search.next()
    while (!step.done) {
      await this.judge.pause()
      step = search.next()
    }
    return step.value
  }
}
