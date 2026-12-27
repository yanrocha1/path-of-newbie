import { describe, expect, it } from 'vitest'
import { UNCHANGED_PLAN, type Poe2BuildPlan, type Poe2TreeModel } from '../engine/build-plan'
import { isUnchanged, nextParts, planLeft } from './plan-steps'

const node = (
  id: number,
  links: readonly number[],
  more: Partial<Poe2TreeModel['nodes'][number]> = {}
): Poe2TreeModel['nodes'][number] => ({
  id,
  links,
  name: String(id),
  kind: 'normal',
  taken: false,
  set: 'both',
  loose: false,
  free: true,
  attribute: null,
  options: null,
  effect: null,
  ...more
})

/** 1 starts; 2 and 3 are taken tips; 4 leads to notable 5; 6 is a jewel socket. */
const TREE: Poe2TreeModel = {
  nodes: [
    node(1, [2, 3, 4, 6], { kind: 'classstart', taken: true, free: false }),
    node(2, [1], { taken: true }),
    node(3, [1, 7], { taken: true }),
    node(4, [1, 5]),
    node(5, [4], { kind: 'notable' }),
    node(6, [1], { kind: 'socket' }),
    node(7, [3], { taken: true })
  ],
  effects: [],
  before: { hits: 100, damage: 100, toughness: 100 },
  floors: {},
  minion: false,
  mostSetPoints: 24
}

const WHOLE: Poe2BuildPlan = {
  ...UNCHANGED_PLAN,
  items: [
    { slot: 'Gloves', raw: 'new gloves' },
    { slot: 'Jewel 6', raw: 'new jewel' }
  ],
  runes: [
    { slot: 'Gloves', socket: 1, rune: 'Iron Rune' },
    { slot: 'Boots', socket: 1, rune: 'Body Rune' }
  ],
  add: [4, 5, 6],
  remove: [2, 3, 7]
}
const options = { goal: 'damage', sparePoints: 0 } as const
const ahead = (done: Poe2BuildPlan): readonly Poe2BuildPlan[] =>
  nextParts(WHOLE, done, { model: TREE, before: TREE.before }, options)

describe('nextParts', () => {
  it('keeps together what only works together', () => {
    const parts = ahead(UNCHANGED_PLAN).map((part) => ({
      items: part.items.map(({ slot }) => slot),
      runes: part.runes.map(({ slot }) => slot),
      add: part.add
    }))
    expect(parts).toEqual([
      { items: ['Gloves'], runes: ['Gloves'], add: [] },
      { items: [], runes: ['Boots'], add: [] },
      { items: [], runes: [], add: [4, 5] },
      { items: ['Jewel 6'], runes: [], add: [6] }
    ])
  })

  it('gives a point back for each one it takes, and ends at the whole plan', () => {
    let done = UNCHANGED_PLAN
    while (!isUnchanged(planLeft(WHOLE, done))) {
      const [next] = ahead(done)
      expect(next.add.length).toBeLessThanOrEqual(next.remove.length)
      // Node 7 hangs from node 3, so it leaves first.
      expect(next.remove.includes(3) && !next.remove.includes(7)).toBe(false)
      done = next
    }
    expect(done).toEqual(WHOLE)
  })
})
