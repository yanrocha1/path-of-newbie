import { describe, expect, it } from 'vitest'
import type { Poe2TreeModel, Poe2TreeModelNode } from '../engine/build-plan'
import { searchTree, takePath, type TreeSearchOptions } from './tree-search'
import type { TreePlan } from './tree-state'

const START = 1
const UNCHANGED: TreePlan = { add: [], remove: [], attributes: [], mainOnly: [] }

type Sketch = Partial<Omit<Poe2TreeModelNode, 'links' | 'effect'>> & {
  readonly id: number
  readonly delta?: Readonly<Record<string, number>>
  readonly hidden?: boolean
}

/** Nodes in a line of links, each with what it gives when it changes sides. */
function model(
  sketches: readonly Sketch[],
  links: readonly (readonly [number, number])[],
  floors: Readonly<Record<string, number>> = {}
): Poe2TreeModel {
  return {
    nodes: sketches.map(({ delta: _delta, hidden: _hidden, ...node }, index) => ({
      name: String(node.id),
      kind: 'normal',
      taken: false,
      set: 'both',
      loose: false,
      free: true,
      attribute: null,
      options: null,
      ...node,
      links: links.flatMap(([a, b]) => (a === node.id ? [b] : b === node.id ? [a] : [])),
      effect: index
    })),
    effects: sketches.map(({ delta = {}, hidden = false }) => ({ delta, hidden })),
    before: { hits: 100, damage: 100, toughness: 100, '=Life': 100 },
    floors,
    minion: true,
    mostSetPoints: 24
  }
}

function bestTree(tree: Poe2TreeModel, options: Partial<TreeSearchOptions> = {}): TreePlan | null {
  const search = searchTree(tree, UNCHANGED, {
    goal: 'damage',
    sparePoints: 0,
    seed: 1,
    steps: 300,
    keep: 5,
    ...options
  })
  let step = search.next()
  while (!step.done) {
    step = search.next()
  }
  return step.value[0] ?? null
}

const start: Sketch = { id: START, kind: 'classstart', taken: true, free: false }

describe('searchTree', () => {
  it('pays for a longer path with the points worth least', () => {
    const tree = model(
      [
        start,
        { id: 2, taken: true, delta: { hits: -1 } },
        { id: 3, taken: true, delta: { hits: -1 } },
        { id: 4, taken: true, delta: { hits: -15 } },
        { id: 5 },
        { id: 6, delta: { hits: 20 } }
      ],
      [
        [START, 2],
        [2, 3],
        [START, 4],
        [START, 5],
        [5, 6]
      ]
    )
    expect(bestTree(tree)).toEqual({ add: [5, 6], remove: [2, 3], attributes: [], mainOnly: [] })
  })

  it('leaves alone what PoB2 cannot see and whatever holds it up', () => {
    const tree = model(
      [
        start,
        { id: 2, taken: true },
        { id: 3, taken: true, hidden: true },
        { id: 4, taken: true, free: false, kind: 'socket' },
        { id: 5, delta: { hits: 50 } }
      ],
      [
        [START, 2],
        [2, 3],
        [START, 4],
        [START, 5]
      ]
    )
    expect(bestTree(tree)).toBeNull()
  })

  it('refuses more damage when it takes a number below its floor, unless another point pays', () => {
    const greedy: Sketch = { id: 2, delta: { hits: 30, '=Life': -10 } }
    const floors = { '=Life': 99 }
    const spare = { sparePoints: 2 }
    expect(bestTree(model([start, greedy], [[START, 2]], floors), spare)).toBeNull()
    const paid = model(
      [start, greedy, { id: 3, delta: { '=Life': 10 } }],
      [
        [START, 2],
        [START, 3]
      ],
      floors
    )
    expect(bestTree(paid, spare)?.add).toEqual([2, 3])
  })

  it('does not hang points for both weapons on a point for one of them', () => {
    const tree = model(
      [start, { id: 2, taken: true, set: 'other', free: false }, { id: 3, delta: { hits: 30 } }],
      [
        [START, 2],
        [2, 3]
      ]
    )
    expect(bestTree(tree, { sparePoints: 1 })).toBeNull()
  })
})

describe('weapon set points', () => {
  const tree = (kind: string) =>
    model(
      [
        start,
        { id: 2, taken: true, set: 'other', free: false },
        { id: 3, taken: true, set: 'other', free: false },
        { id: 4 },
        { id: 5, kind, delta: { hits: 30 } }
      ],
      [
        [START, 2],
        [2, 3],
        [START, 4],
        [4, 5]
      ]
    )

  it('spends on the main skill what the other set already paid for', () => {
    const best = bestTree(tree('notable'))
    expect(best?.add).toEqual([4, 5])
    expect(best?.mainOnly.toSorted()).toEqual([4, 5])
  })

  it('does not take a jewel socket with them, which always counts for both', () => {
    expect(bestTree(tree('socket'))).toBeNull()
  })
})

describe('takePath', () => {
  const tree = (weak: Partial<Sketch>) =>
    model(
      [
        start,
        { id: 2, taken: true, delta: { hits: -9 } },
        { id: 3, taken: true, ...weak },
        { id: 4 },
        { id: 5, kind: 'socket' }
      ],
      [
        [START, 2],
        [START, 3],
        [START, 4],
        [4, 5]
      ],
      { '=Life': 99 }
    )
  const options = { goal: 'damage', sparePoints: 1 } as const

  it('pays for the way with the point worth least', () => {
    const paid = takePath(tree({ delta: { hits: -1 } }), UNCHANGED, [4, 5], options)
    expect(paid).toEqual({ add: [4, 5], remove: [3], attributes: [], mainOnly: [] })
  })

  it('gives back damage before what the build cannot lose', () => {
    const paid = takePath(tree({ delta: { '=Life': -20 } }), UNCHANGED, [4, 5], options)
    expect(paid?.remove).toEqual([2])
  })
})
