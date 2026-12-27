import { describe, expect, it } from 'vitest'
import { ascendancySets, type AscendancyNode } from './ascendancy-sets'

const node = (id: number, links: number[], more: Partial<AscendancyNode> = {}): AscendancyNode => ({
  id,
  links,
  notable: false,
  free: false,
  pickable: true,
  ...more
})
const notable = (id: number, links: number[], more: Partial<AscendancyNode> = {}): AscendancyNode =>
  node(id, links, { notable: true, ...more })

const START = 1
const sorted = (sets: readonly (readonly number[])[]): number[][] =>
  sets.map((set) => set.toSorted((a, b) => a - b)).toSorted((a, b) => a[1] - b[1])

describe('ascendancySets', () => {
  // 1 - 2 - 3* - 4 - 5*   and   1 - 6 - 7*
  const tree = [
    node(2, [START, 3]),
    notable(3, [2, 4]),
    node(4, [3, 5]),
    notable(5, [4]),
    node(6, [START, 7]),
    notable(7, [6])
  ]

  it('pays for the whole path and leaves no room for another notable', () => {
    expect(sorted(ascendancySets(START, tree, 4))).toEqual([
      [2, 3, 4, 5],
      [2, 3, 6, 7]
    ])
  })

  it('never goes through a notable PoB2 cannot measure', () => {
    const hidden = tree.map((one) => (one.id === 3 ? { ...one, pickable: false } : one))
    expect(sorted(ascendancySets(START, hidden, 4))).toEqual([[6, 7]])
  })

  it('takes no point for what comes with the ascendancy', () => {
    const gift = tree.map((one) => (one.id === 3 ? { ...one, free: true, links: [START, 4] } : one))
    expect(sorted(ascendancySets(START, gift, 2))).toEqual([
      [3, 4, 5],
      [3, 6, 7]
    ])
  })
})
