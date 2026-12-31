import { expect, it } from 'vitest'
import { orderParts, type PartFacts } from '../../../../shared/poe2/build'
import { partRanges } from './parts-ranges'

const part = (id: string, nameLevel: number | null, lastLevel: number | null): PartFacts => ({
  id,
  name: id,
  file: id,
  guide: '',
  className: 'Witch',
  ascendancy: null,
  points: nameLevel ?? 60,
  fileLevel: null,
  nameLevel,
  lastLevel
})
const shown = (parts: readonly PartFacts[]): unknown =>
  partRanges(orderParts(parts)).map((one) => [one.part?.id ?? null, one.from, one.to])

it('says a phase is missing only where the files themselves leave levels out', () => {
  expect(shown([part('c', 68, 100), part('a', 1, 30), part('b', 31, 52)])).toEqual([
    ['a', 1, 30],
    ['b', 31, 52],
    [null, 53, 67],
    ['c', 68, 100]
  ])
  // Nothing tells where the first one ends: it goes until the next.
  expect(shown([part('a', 1, null), part('b', 40, null)])).toEqual([
    ['a', 1, 39],
    ['b', 40, 100]
  ])
  // It stops a little before the last level.
  expect(shown([part('a', 1, 60), part('b', 61, 90)])).toEqual([
    ['a', 1, 60],
    ['b', 61, 90],
    [null, 91, 100]
  ])
  // Neither the beginning nor the end came.
  expect(shown([part('b', 31, 52)])).toEqual([
    [null, 1, 30],
    ['b', 31, 52],
    [null, 53, 100]
  ])
})
