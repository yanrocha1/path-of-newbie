// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useLive as useGame } from './live-character'
import { PlayTime } from './PlayTime'

const game: Poe2LiveCharacter = { level: 30, taken: null, source: 'game-log', at: null }

afterEach(cleanup)

it('leaves out what is not known instead of a zero, and says when the game is closed', () => {
  usePoe2Preferences.setState({ language: 'pt' })
  useGame.setState({ game })
  const { container } = render(<PlayTime />)
  const said = (playTime?: LiveState['playTime']): string | null => {
    act(() => useLive.setState({ state: { ...LIVE_OFF, on: true, playTime } }))
    return container.textContent
  }
  expect(said({ level: 145, since: '19:05', isOpen: true })).toBe(
    '2 h 25 min neste nível · hoje desde 19:05'
  )
  expect(said({ level: 38, since: '19:05', isOpen: false })).toBe(
    '38 min neste nível · jogo fechado'
  )
  expect(said({ level: null, since: '19:05', isOpen: true })).toBe('hoje desde 19:05')
  expect(said({ level: null, since: '19:05', isOpen: false })).toBe('')
  expect(said()).toBe('')
})

it('says nothing beside the build of another character', () => {
  const playTime = { level: 38, since: '19:05', isOpen: true }
  useLive.setState({ state: { ...LIVE_OFF, on: true, playTime } })
  useGame.setState({ game })
  const { container } = render(<PlayTime />)
  expect(container.textContent).not.toBe('')
  for (const other of [null, { ...game, elsewhere: true as const }]) {
    act(() => useGame.setState({ game: other }))
    expect(container.textContent).toBe('')
  }
})
