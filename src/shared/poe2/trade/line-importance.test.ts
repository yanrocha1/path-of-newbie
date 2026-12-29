import { expect, it } from 'vitest'
import { lineImportance } from './line-importance'

it('never lets go of what made the price of the real dagger', () => {
  const engulf = lineImportance({
    shape: 'trigger engulf in darkness on hit with chaos skills',
    kind: 'dagger',
    value: 0,
    tier: 1,
    isFractured: true
  })
  const levels = lineImportance({
    shape: '# to level of all attack skills',
    kind: 'dagger',
    value: 2,
    tier: 1
  })
  expect(engulf.isSpecial).toBe(true)
  expect(engulf.worth).toBeGreaterThanOrEqual(levels.worth)
})
