import { expect, it, vi } from 'vitest'
import { NO_SESSION_HELP } from '../../../shared/poe2/session-help'
import { filterTool, readFilterWish, wishedFrom, type FilterWish } from './filter-tool'

const NOTHING: FilterWish = { change: null, neverHide: [], mayHide: [] }

it('reads only the words of the tool, and never a line for the file', () => {
  expect(readFilterWish({})).toEqual(NOTHING)
  expect(readFilterWish({ change: 'cleaner', never_hide: ['Belts', 'Belts'] })).toEqual({
    change: 'cleaner',
    neverHide: ['Belts'],
    mayHide: []
  })
  for (const wrong of [
    'cleaner',
    { change: 'all' },
    { never_hide: 'Belts' },
    { never_hide: ['Belts"\r\nHide\r\n'] },
    { may_hide: ['Uniques'] }
  ]) {
    expect(readFilterWish(wrong)).toBeNull()
  }
})

it('goes one step at a time, and keeps what was ordered before', () => {
  const now = { step: 2, keep: ['Rings'] } as const
  const from = (wish: Partial<FilterWish>) => wishedFrom({ ...NOTHING, ...wish }, now)
  expect(from({ change: 'cleaner' })).toEqual({ step: 3, keep: ['Rings'] })
  expect(from({ change: 'looser', neverHide: ['Belts'] })).toEqual({
    step: 1,
    keep: ['Rings', 'Belts']
  })
  expect(from({ mayHide: ['Rings'] })).toEqual({ step: 2, keep: [] })
  expect(wishedFrom({ ...NOTHING, change: 'cleaner' }, { step: 5, keep: [] })).toMatchObject({
    step: 5
  })
})

it('tells which filter the game was left with, only where the files of the game are open', async () => {
  let isOpen = false
  const run = filterTool({
    desk: {
      get: async () => NO_SESSION_HELP,
      ask: vi.fn(),
      inGame: async () => 'Pretend strict'
    },
    takeTurn: () => null,
    mayRead: () => isOpen
  })
  expect((await run({}, 'chat')).text).not.toContain('Pretend strict')
  isOpen = true
  expect((await run({}, 'chat')).text).toContain('Pretend strict')
})
