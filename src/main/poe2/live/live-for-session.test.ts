import { expect, it } from 'vitest'
import type { Poe2KeptBuild } from '../../../shared/poe2/build'
import type { LiveOption, LiveState } from '../../../shared/poe2/live'
import { liveForSession } from './live-for-session'
import { playedReader } from './played'

const option = (id: string, className: string): LiveOption =>
  ({ id, className, level: 5, points: 3 }) as LiveOption
const FIRST = option('c1', 'Ranger')
const SAME_CLASS = option('c2', 'Ranger')
const OTHER_CLASS = option('c3', 'Witch')

const kept = [
  {
    id: 'b1',
    current: true,
    className: 'Ranger',
    ascendancy: null,
    characters: ['c1'],
    refused: []
  }
] as unknown as readonly Poe2KeptBuild[]

/** `characters`: the one shown first. */
const alone = (characters: readonly LiveOption[], more: Partial<LiveState> = {}) => {
  const state = {
    on: true,
    isReading: false,
    character: { level: 5 },
    question: null,
    characters,
    ...more
  } as unknown as LiveState
  const store = {
    listKept: async () => kept,
    getSaved: async () => null,
    openKept: async () => null
  }
  const { live } = liveForSession({
    desk: { state: () => state, who: () => ({ is: 'unsure', known: [] }) },
    service: {
      readAs: async () => ({ status: 'not-calculated', reason: 'engine-error' })
    } as never,
    played: playedReader(store, () => state),
    own: async () => null,
    build: () => 0,
    store
  })
  return live.withoutBuild()
}

it('says who plays without a build only when the game leaves no doubt', async () => {
  expect(await alone([OTHER_CLASS, FIRST])).toBe('c3')
  // The build of their class is of another of their characters.
  expect(await alone([SAME_CLASS, FIRST])).toBe('c2')
  expect(await alone([FIRST, OTHER_CLASS])).toBeNull()
  expect(await alone([OTHER_CLASS, FIRST], { isReading: true })).toBeNull()
  expect(await alone([OTHER_CLASS, FIRST], { character: null })).toBeNull()
  expect(await alone([OTHER_CLASS, FIRST], { on: false })).toBeNull()
  expect(await alone([])).toBeNull()
  const question = { id: 'q', isSwitch: true, options: [FIRST, OTHER_CLASS] }
  expect(await alone([FIRST, OTHER_CLASS], { question })).toBeNull()
})
