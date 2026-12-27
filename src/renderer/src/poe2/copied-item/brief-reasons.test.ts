import { expect, it } from 'vitest'
import type { CopiedReason } from '../../../../shared/poe2/copied-item'
import { mostToldOf } from './brief-reasons'

const number = (what: 'life' | 'fire' | 'cold', better: boolean): CopiedReason => ({
  is: 'number',
  what,
  minion: false,
  before: 1,
  after: 2,
  better
})
const lack = (what: 'str' | 'dex' | 'int'): CopiedReason => ({ is: 'lack', what, missing: 5 })
const GAIN = number('life', true)
const LOSS = number('fire', false)

it('tells all of them while they fit', () => {
  const all = [GAIN, LOSS, number('cold', false)]
  expect(mostToldOf([], all)).toEqual({ needs: [], reasons: all, moreWorse: 0 })
})

it('always leaves a place for a gain and a loss, and counts what gets worse and is not told', () => {
  const told = mostToldOf(
    [lack('str'), lack('dex'), lack('int')],
    [GAIN, LOSS, number('cold', false)]
  )
  expect(told.needs).toEqual([lack('str'), lack('dex')])
  expect(told.reasons).toEqual([GAIN, LOSS])
  expect(told.moreWorse).toBe(2)
})

it('does not count a gain left out as something worse', () => {
  expect(mostToldOf([lack('str')], [GAIN, LOSS, number('cold', true)]).moreWorse).toBe(0)
})
