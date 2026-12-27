import { expect, it } from 'vitest'
import { shownChange } from './shown-change'
import type { SwapWorseId } from './swap-worse'

const written = (what: SwapWorseId, before: number, after: number): string | null => {
  const shown = shownChange({ what, before, after })
  return (
    shown &&
    [shown.before, shown.after]
      .map(({ value, digits }) =>
        value.toLocaleString('en-US', { maximumFractionDigits: digits, useGrouping: false })
      )
      .join('>')
  )
}

it.each<[string, SwapWorseId, number, number, string]>([
  ['whole numbers when they differ', 'mana', 504.4, 494.2, '504>494'],
  ['one decimal when they would read the same', 'manaRegen', 37.4, 36.9, '37.4>36.9'],
  ['one decimal on both sides of twenty', 'manaRegen', 20.3, 19.97, '20.3>20'],
  ['the same for a percentage', 'moveSpeed', 1.104, 1.098, '110.4>109.8'],
  ['a decimal at once for a short number', 'pierce', 2.5, 2.1, '2.5>2.1'],
  ['a fall below zero', 'lifeRegen', 0.2, -0.3, '0.2>-0.3'],
  ['a wait in tenths', 'cooldown', 4, 6.25, '4>6.3'],
  ['hundredths of a short wait, which is felt', 'cooldown', 0.26, 0.34, '0.26>0.34']
])('writes %s', (_name, what, before, after, said) => {
  expect(written(what, before, after)).toBe(said)
})

it('has nothing to say of what one decimal does not tell apart', () => {
  expect(written('manaRegen', 37.04, 37.01)).toBeNull()
  expect(written('fire', 60, 60)).toBeNull()
})
