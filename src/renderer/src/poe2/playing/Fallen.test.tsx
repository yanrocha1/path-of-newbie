// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LIVE_OFF, type LiveState } from '../../../../shared/poe2/live'
import type { Poe2LiveCharacter } from '../../../../shared/poe2/live/live-character'
import { textsIn } from '../i18n/texts'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useFallenHelp } from './Fallen'
import { useFallen } from './fallen-offer'
import { useLive as useGame } from './live-character'

const ask = vi.hoisted(() => vi.fn())
vi.mock('../chat/ask-in-conversation', () => ({ askInConversation: ask }))

const { t } = textsIn('pt')
const game: Poe2LiveCharacter = { level: 30, taken: null, source: 'game-log', at: null }
const Tab = () => {
  const help = useFallenHelp()
  return help && (help.line ?? help.answer)
}
const state: LiveState = { ...LIVE_OFF, on: true }
const dies = (at: string): void =>
  act(() => useLive.setState({ state: { ...state, death: `2026/12/01 ${at}` } }))
const offers = () => screen.queryAllByRole('button', { name: t('fallenOffer') })

beforeEach(() => {
  ask.mockClear()
  usePoe2Preferences.setState({ language: 'pt' })
  useFallen.setState({ answered: null, open: false })
  useLive.setState({ state })
  useGame.setState({ game })
  render(<Tab />)
})
afterEach(cleanup)

it('offers help once for several deaths, and stays quiet for a while after the answer', () => {
  expect(offers()).toHaveLength(0)
  dies('21:00:00')
  dies('21:01:00')
  expect(offers()).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: t('notNow') }))
  expect(offers()).toHaveLength(0)
  dies('21:10:59')
  expect(offers()).toHaveLength(0)
  dies('21:11:00')
  expect(offers()).toHaveLength(1)
})

it('says nothing beside the build of another character', () => {
  dies('21:00:00')
  for (const other of [null, { ...game, elsewhere: true as const }]) {
    act(() => useGame.setState({ game: other }))
    expect(offers()).toHaveLength(0)
  }
  act(() => useGame.setState({ game }))
  expect(offers()).toHaveLength(1)
})

it('writes the question and is over, and goes away with the following', () => {
  dies('21:00:00')
  fireEvent.click(offers()[0]!)
  // With no number of the pieces nor of the build, no weak point is made up.
  expect(screen.getByRole('region').textContent).toContain(t('fallenUnknown'))
  expect(ask).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: t('fallenAsk') }))
  expect(ask).toHaveBeenCalledExactlyOnceWith(t('fallenQuestion'))
  expect(screen.queryByRole('region')).toBeNull()

  dies('22:00:00')
  fireEvent.click(offers()[0]!)
  act(() => useLive.setState({ state: LIVE_OFF }))
  expect(screen.queryByRole('region')).toBeNull()
})

it('offers again after the clock was set back, and never opens by itself for another death', () => {
  dies('21:00:00')
  fireEvent.click(screen.getByRole('button', { name: t('notNow') }))
  dies('19:00:00')
  expect(offers()).toHaveLength(1)
  fireEvent.click(offers()[0]!)
  act(() => useLive.setState({ state }))
  dies('19:20:00')
  expect(offers()).toHaveLength(1)
})
