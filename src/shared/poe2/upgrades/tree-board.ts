import type { Poe2TreeModel, Poe2TreeModelNode } from '../engine/build-plan'
import { copyState, countPoints, type SetPoints, type TreePlan, type TreeState } from './tree-state'
import { CHANGE_COST, TreeSums, attributeAt, choiceOf, type TreeSumsOptions } from './tree-sums'

export type TreeBoardOptions = TreeSumsOptions & {
  /** What each node away from the starting tree takes from the score: the sums get worse with the
   *  distance, so a good tree close by is worth more than a better one far away. */
  readonly stepCost?: number
}

export type PathChoice = {
  readonly points: number
  readonly most: number
  readonly luck: () => number
  readonly bold?: boolean
}

const LONGEST_BRANCH = 9

/** The passive tree and the rules of moving on it: everything stays linked to the start. */
export class TreeBoard {
  readonly start: TreeState
  private readonly points: SetPoints
  private readonly mostSetPoints: number
  readonly sums: TreeSums
  private readonly nodes: readonly Poe2TreeModelNode[]
  /** Where the class starts, and any other start a jewel opens. */
  private readonly roots: readonly number[]
  private readonly fileChoice: readonly number[]
  /** Taken with no path to the start, for a reason the model does not know. */
  private readonly stuck: readonly boolean[]
  /** Nodes a jewel lets in without a path. */
  private readonly unlinked: readonly number[]
  private readonly seenAt: Int32Array
  private readonly stepCost: number
  private stamp = 0
  private readonly depth: Int32Array
  private readonly worth: Float64Array
  private readonly from: Int32Array

  constructor(model: Poe2TreeModel, plan: TreePlan, options: TreeBoardOptions) {
    this.stepCost = options.stepCost ?? 0
    const { nodes } = model
    const added = new Set(plan.add)
    const removed = new Set(plan.remove)
    const chosen = new Map(plan.attributes.map(({ id, attribute }) => [id, choiceOf(attribute)]))
    const startsIn = nodes.map(({ id, taken }) => (taken ? !removed.has(id) : added.has(id)))
    this.nodes = nodes
    this.sums = new TreeSums(model, startsIn, options)
    this.fileChoice = nodes.map(({ attribute }) => choiceOf(attribute))
    this.roots = nodes.flatMap(({ kind }, at) => (kind === 'classstart' ? [at] : []))
    this.unlinked = nodes.flatMap(({ loose }, at) => (loose ? [at] : []))
    this.seenAt = new Int32Array(nodes.length)
    this.depth = new Int32Array(nodes.length)
    this.worth = new Float64Array(nodes.length)
    this.from = new Int32Array(nodes.length)
    this.points = countPoints(nodes.filter(({ taken }) => taken).map(({ set }) => set))
    this.mostSetPoints = model.mostSetPoints
    this.start = {
      isIn: Uint8Array.from(startsIn, Number),
      choice: Int8Array.from(nodes, ({ id }, at) => chosen.get(id) ?? this.fileChoice[at]),
      total: new Float64Array(this.sums.count),
      used: nodes.filter(({ set }, at) => startsIn[at] && set !== 'other').length
    }
    const held = this.reach(this.start.isIn, -1)
    this.stuck = nodes.map((_, at) => this.start.isIn[at] === 1 && this.seenAt[at] !== held)
  }

  /** How many nodes may count for the main skill. A weapon set point gives one node to each set, so
   *  the main one also has whatever the other set leaves over. */
  budget(sparePoints: number): number {
    return this.points.both + Math.max(this.points.main, this.points.other) + sparePoints
  }

  /** Marks what the start still reaches without passing through `without`. */
  private reach(isIn: Uint8Array, without: number): number {
    this.stamp += 1
    if (without >= 0) {
      this.seenAt[without] = this.stamp
    }
    const queue = [...this.roots]
    queue.forEach((root) => (this.seenAt[root] = this.stamp))
    for (let at = 0; at < queue.length; at += 1) {
      const { set } = this.nodes[queue[at]]
      for (const next of this.sums.links[queue[at]]) {
        // What serves one weapon cannot hold up what serves both, nor the other weapon.
        const holds = set === 'both' || this.nodes[next].set === set
        if (isIn[next] && this.seenAt[next] !== this.stamp && holds) {
          this.seenAt[next] = this.stamp
          queue.push(next)
        }
      }
    }
    // They stay by themselves, but no path goes on from them.
    this.unlinked
      .filter((node) => isIn[node] && node !== without)
      .forEach((node) => (this.seenAt[node] = this.stamp))
    return this.stamp
  }

  flip(state: TreeState, node: number, isIn: boolean, choice: number): void {
    this.sums.add(state.total, this.sums.of(node, state.isIn[node] === 1, state.choice[node]), -1)
    this.sums.add(state.total, this.sums.of(node, isIn, choice), 1)
    state.used += Number(isIn) - state.isIn[node]
    state.isIn[node] = Number(isIn)
    state.choice[node] = choice
  }

  scoreOf(state: TreeState): number {
    let changes = 0
    let steps = 0
    for (let at = 0; at < this.nodes.length; at += 1) {
      const same = state.isIn[at] && state.choice[at] === this.fileChoice[at]
      changes += Number(this.nodes[at].taken && !same)
      steps += Number(
        state.isIn[at] !== this.start.isIn[at] || state.choice[at] !== this.start.choice[at]
      )
    }
    return this.sums.score(state.total) - CHANGE_COST * changes - this.stepCost * steps
  }

  /** Nodes in the tree that may leave it. */
  movable(state: TreeState): readonly number[] {
    return this.nodes.flatMap((_, at) => (state.isIn[at] && this.sums.free[at] ? [at] : []))
  }

  bestChoice(state: TreeState, node: number): number {
    if (!this.sums.hasChoice(node)) {
      return -1
    }
    let best = 0
    let most = -Infinity
    for (let choice = 0; choice < 3; choice += 1) {
      const gain = this.sums.gain(state.total, this.sums.of(node, true, choice))
      if (gain > most) {
        most = gain
        best = choice
      }
    }
    return best
  }

  /** Takes out a node and all that hangs from it; false when some of it has to stay. */
  cut(state: TreeState, node: number): boolean {
    const reached = this.reach(state.isIn, node)
    const branch = [node]
    for (let at = 0; at < this.nodes.length; at += 1) {
      if (at !== node && state.isIn[at] && this.seenAt[at] !== reached && !this.stuck[at]) {
        branch.push(at)
      }
    }
    if (branch.length > LONGEST_BRANCH || branch.some((at) => !this.sums.free[at])) {
      return false
    }
    branch.forEach((at) => this.flip(state, at, false, this.fileChoice[at]))
    return true
  }

  /** The starting tree with a path more and an attribute in every new node, giving back what is worth
   *  least until it fits. Null when it cannot. */
  settled(points: number, path: readonly number[] = []): TreeState | null {
    let state = copyState(this.start)
    this.take(
      state,
      this.nodes.flatMap(({ id }, at) => (path.includes(id) && !state.isIn[at] ? [at] : []))
    )
    this.nodes.forEach(({ taken }, at) => {
      if (!taken && state.isIn[at] && state.choice[at] < 0 && this.sums.hasChoice(at)) {
        this.flip(state, at, true, this.bestChoice(state, at))
      }
    })
    while (state.used > points) {
      const before = this.scoreOf(state)
      const broken = this.sums.broken(state.total)
      let next: TreeState | null = null
      let least = Infinity
      for (const node of this.movable(state)) {
        const tried = copyState(state)
        if (this.cut(tried, node)) {
          const freed = Math.min(state.used - tried.used, state.used - points)
          // What takes nothing below its floor comes first, whatever it costs.
          const breaks = Math.max(0, this.sums.broken(tried.total) - broken)
          const cost = (before - this.scoreOf(tried)) / freed + breaks
          if (cost < least) {
            least = cost
            next = tried
          }
        }
      }
      if (!next) {
        return null
      }
      state = next
    }
    return state
  }

  take(state: TreeState, path: readonly number[]): void {
    path.forEach((node) => this.flip(state, node, true, this.bestChoice(state, node)))
  }

  /** The paths worth most for each point, up to `points` long. `luck` keeps the choice varied, and
   *  a bold choice looks only at the goal, leaving what it breaks for later points to mend. */
  pathsOut(
    state: TreeState,
    { points, most, luck, bold = false }: PathChoice
  ): readonly (readonly number[])[] {
    const { depth, worth, from } = this
    depth.fill(-1)
    let layer: number[] = []
    const reached = this.reach(state.isIn, -1)
    for (let at = 0; at < this.nodes.length; at += 1) {
      if (state.isIn[at]) {
        depth[at] = 0
        worth[at] = 0
        if (this.seenAt[at] === reached && this.nodes[at].set !== 'other') {
          layer.push(at)
        }
      }
    }
    const ends: { readonly node: number; readonly rate: number }[] = []
    for (let step = 1; step <= points && layer.length > 0; step += 1) {
      layer = this.nextLayer(layer, step)
      const alone = step === 1 ? this.withoutPath() : []
      for (const node of [...layer, ...alone]) {
        const own = this.sums.of(node, true, this.bestChoice(state, node))
        const back = this.nodes[node].taken ? CHANGE_COST : 0
        worth[node] += (bold ? this.sums.goalOf(own) : this.sums.gain(state.total, own)) + back
        if (worth[node] > 0) {
          const rate = (worth[node] / step) * luck()
          const worse = ends.findIndex((end) => rate > end.rate)
          const place = worse === -1 ? ends.length : worse
          if (place < most) {
            ends.splice(place, 0, { node, rate })
            ends.length = Math.min(ends.length, most)
          }
        }
      }
    }
    return ends.map(({ node }) => {
      const path = [node]
      while (depth[path[0]] > 1) {
        path.unshift(from[path[0]])
      }
      return path
    })
  }

  /** Nodes that need no path, and so are not one either. */
  private withoutPath(): readonly number[] {
    const alone = this.unlinked.filter((node) => this.depth[node] < 0 && this.sums.free[node])
    for (const node of alone) {
      this.depth[node] = 1
      this.worth[node] = 0
    }
    return alone
  }

  private nextLayer(layer: readonly number[], step: number): number[] {
    const { depth, worth, from } = this
    const next: number[] = []
    for (const node of layer) {
      for (const other of this.sums.links[node]) {
        const holds = this.nodes[node].set === 'both' || this.nodes[other].set === 'main'
        if (!holds || !this.sums.free[other] || (depth[other] >= 0 && depth[other] !== step)) {
          continue
        }
        if (depth[other] < 0) {
          depth[other] = step
          worth[other] = -Infinity
          next.push(other)
        }
        if (worth[node] > worth[other]) {
          worth[other] = worth[node]
          from[other] = node
        }
      }
    }
    return next
  }

  /** The whole difference between this tree and the one in the file. Null when it only fits with more
   *  weapon set points than its new nodes can take. */
  planOf(state: TreeState, budget: number): TreePlan | null {
    const { nodes, fileChoice } = this
    const added = nodes.flatMap(({ taken }, at) => (!taken && state.isIn[at] ? [at] : []))
    const kept = nodes.filter(({ set }, at) => set === 'main' && state.isIn[at]).length
    const mainOnly = this.inMainSet(state, added, state.used - (budget - this.points.other) - kept)
    if (!mainOnly || kept + mainOnly.size > this.mostSetPoints) {
      return null
    }
    const idAt = (at: number): number => nodes[at].id
    return {
      add: added.map(idAt),
      remove: nodes.flatMap(({ id, taken }, at) => (taken && !state.isIn[at] ? [id] : [])),
      attributes: nodes.flatMap(({ id, taken }, at) => {
        const moved = !taken || state.choice[at] !== fileChoice[at]
        return state.isIn[at] && moved && state.choice[at] >= 0
          ? [{ id, attribute: attributeAt(state.choice[at]) }]
          : []
      }),
      mainOnly: [...mainOnly].map(idAt)
    }
  }

  /** New nodes to pay with points of the main set alone, from the tips inwards. */
  private inMainSet(
    state: TreeState,
    added: readonly number[],
    most: number
  ): ReadonlySet<number> | null {
    const chosen = new Set<number>()
    const holdsNothing = (node: number): boolean => {
      const reached = this.reach(state.isIn, node)
      return state.isIn.every(
        (isIn, at) =>
          !isIn || at === node || chosen.has(at) || this.seenAt[at] === reached || this.stuck[at]
      )
    }
    while (chosen.size < most) {
      const next = added.find(
        (at) =>
          !chosen.has(at) &&
          ['normal', 'notable', 'attribute'].includes(this.nodes[at].kind) &&
          holdsNothing(at)
      )
      if (next === undefined) {
        return null
      }
      chosen.add(next)
    }
    return chosen
  }
}
