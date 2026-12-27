import { expect, it } from 'vitest'
import { LIVE_OFF, type LiveState } from './live-state'
import { liveTold } from './live-told'

const told = (state: LiveState) =>
  liveTold({
    state,
    tree: null,
    build: null,
    whichBuild: 'no-build',
    pieces: [],
    isWhoKnown: true,
    numbers: null
  })

it('never tells the AI of a death, nor of when the person plays', () => {
  const state: LiveState = {
    ...LIVE_OFF,
    on: true,
    ai: 'on',
    className: 'witch',
    character: { level: 12, taken: null, source: 'game-log', at: null }
  }
  const plain = told(state)
  expect(plain).not.toBeNull()
  const playTime = { level: 38, since: '19:05', isOpen: true }
  expect(told({ ...state, death: '2026/12/01 10:00:09', playTime })).toEqual(plain)
})
