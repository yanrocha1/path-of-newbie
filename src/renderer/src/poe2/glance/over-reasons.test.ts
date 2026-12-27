import { expect, it } from 'vitest'
import type { CopiedReason } from '../../../../shared/poe2/copied-item'
import { copiedResult } from '../copied-item/copied-item.fixture'
import { fewReasons } from './over-reasons'

const number = (what: 'life' | 'damage' | 'fire' | 'cold', better: boolean): CopiedReason => ({
  is: 'number',
  what,
  minion: false,
  before: 10,
  after: better ? 20 : 5,
  better
})

it('never hides a loss behind gains, and counts the ones left out', () => {
  const [a, b, c, cold] = [
    number('life', true),
    number('damage', true),
    number('fire', true),
    number('cold', false)
  ]
  expect(fewReasons(copiedResult({ reasons: [a, b, c, cold], moreWorse: 2 }))).toEqual({
    shown: [a, b, cold],
    worse: 2
  })
  const lost = [number('life', false), number('damage', false), number('fire', false), cold]
  expect(fewReasons(copiedResult({ reasons: lost, moreWorse: 1 }))).toEqual({
    shown: lost.slice(0, 3),
    worse: 2
  })
})
