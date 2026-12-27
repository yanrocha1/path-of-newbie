import { expect, it } from 'vitest'
import type { BuildSelection } from './build-view'
import { isUncounted, rewardsMayCover, uncountedRewards } from './campaign-rewards'
import type { Poe2Build } from './index'

const uncounted = (nodes: readonly number[]) =>
  uncountedRewards(
    { sets: { trees: [{ nodes }] } } as unknown as Poe2Build,
    { treeIndex: 1 } as BuildSelection
  )

it('covers a small lack and not a big one', () => {
  const none = uncounted([1, 2])
  expect(rewardsMayCover(none, 'lightning', 7)).toBe(true)
  expect(rewardsMayCover(none, 'lightning', 35)).toBe(false)
  expect(rewardsMayCover(none, 'str', 25)).toBe(false)
})

it('asks of each number only for its own rewards', () => {
  expect(uncounted([7753])).toEqual(expect.arrayContaining(['fire', 'str', 'mana', 'charms']))
  expect(uncounted([7753])).not.toContain('spirit')
  const lightning = uncounted([49308])
  expect(lightning).not.toContain('lightning')
  expect(lightning).toEqual(expect.arrayContaining(['fire', 'cold', 'spirit']))
  expect(rewardsMayCover(lightning, 'lightning', 7)).toBe(false)
  expect(rewardsMayCover(lightning, 'spirit', 84)).toBe(true)
})

it('does not take a point where the person chooses for a resistance it may not give', () => {
  expect(uncounted([7855])).toContain('fire')
  expect(uncounted([7855])).not.toContain('str')
})

it('reads the one answer a card of 0.2.2 kept', () => {
  expect(isUncounted(true, 'spirit')).toBe(true)
  expect(isUncounted(false, 'spirit')).toBe(false)
})
