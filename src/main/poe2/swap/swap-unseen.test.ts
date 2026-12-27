import { expect, it, vi } from 'vitest'
import { readUnseen } from './swap-unseen'

const PARTS: Record<number, unknown> = {
  1: {
    supported: true,
    worn: [{ index: 2, name: 'Old', gain: { manaCost: 0.25 }, seen: false }],
    supports: [{ gemId: 'a', fullyRead: true, swaps: [{ index: 2, gain: { manaCost: 0.9 } }] }],
    nextCursor: 40
  },
  40: {
    supported: true,
    supports: [
      {
        gemId: 'b',
        fullyRead: true,
        swaps: [
          { index: 3, gain: { manaCost: 0.5 } },
          { index: 2, gain: { manaCost: 0.1 } }
        ]
      }
    ]
  }
}
const send = vi.fn(async (body: { op: string; params?: unknown }): Promise<unknown> => {
  if (body.op === 'measureNodeSwaps') {
    return { results: [{ holds: true, gain: { manaCost: 0.33 } }] }
  }
  return PARTS[(body.params as { cursor: number }).cursor]
})
const support = (gemId?: string) =>
  readUnseen({ steps: [{ op: 'support', params: { group: 1, index: 2, gemId } }] })(send)

it('finds the mana cost of one support in its place, in whatever part it comes', async () => {
  expect(await support('b')).toEqual({ manaCost: 0.1, unread: ['out'] })
  expect((await support()).manaCost).toBeCloseTo(-0.2)
  expect(await support('not listed')).toEqual({ manaCost: null, unread: ['out', 'in'] })
})

it('measures the points that really change, and nothing for an item', async () => {
  const points = { add: [1, 2], remove: [2, 3] }
  expect(await readUnseen({ steps: [], points })(send)).toEqual({ manaCost: 0.33, unread: [] })
  expect(send).toHaveBeenLastCalledWith({
    op: 'measureNodeSwaps',
    params: { swaps: [{ add: [1], remove: [3] }] }
  })
  const item = { op: 'item', params: { slot: 'Ring 1', raw: 'x' } } as const
  expect(await readUnseen({ steps: [item] })(send)).toEqual({ manaCost: null, unread: [] })
})
