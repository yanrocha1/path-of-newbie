import { expect, it } from 'vitest'
import { newestFirst } from './newest-first'

it('puts what happened last on top and loses nothing', () => {
  expect(newestFirst(['item a', 'level 22'])).toEqual(['item a', 'level 22'])
  expect(newestFirst(['item a', 'level 23'])).toEqual(['level 23', 'item a'])
  expect(newestFirst(['item a', 'level 23'])).toEqual(['level 23', 'item a'])
  expect(newestFirst(['item b', 'level 23'])).toEqual(['item b', 'level 23'])
  expect(newestFirst(['level 23'])).toEqual(['level 23'])
  expect(newestFirst([])).toEqual([])
})
