import { expect, it } from 'vitest'
import { withCount } from './points-by-hand'

const way = {
  taken: [3, 1, 2, 90],
  fromStart: [1, 2, 3, 4],
  next: [4, 5, 6],
  isAscendancy: (id: number) => id >= 90
}

it('goes on along the way when the person has more points', () => {
  expect(withCount(5, way)).toEqual([3, 1, 2, 4, 5, 90])
  expect(withCount(3, way)).toEqual([3, 1, 2, 90])
  expect(withCount(99, way)).toEqual([3, 1, 2, 4, 5, 6, 90])
})

it('keeps the first of the way when they have fewer, and gives back first what is out of it', () => {
  expect(withCount(2, way)).toEqual([1, 2, 90])
  expect(withCount(3, { ...way, taken: [50, 1, 2, 3] })).toEqual([1, 2, 3])
  expect(withCount(0, way)).toEqual([90])
})
