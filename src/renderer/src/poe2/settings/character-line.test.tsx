// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useLive as useLiveState } from '../live/live-store'
import { useLive } from '../playing/live-character'
import { updatePreferences } from '../preferences/preferences-store'
import { useCharacterLine } from './character-line'

vi.mock('../build/shown-character', () => ({
  useShownCharacter: () => ({ className: 'Witch', ascendancy: 'Lich', level: 14, example: false })
}))

afterEach(cleanup)

it('has the class of who plays, and the one of the build while they play something else', () => {
  updatePreferences({ language: 'pt' })
  const game = { level: 14, taken: null, source: 'game-log', at: null } as const
  useLiveState.setState({ state: { className: 'witch' } as never })
  useLive.setState({ game })
  const { result } = renderHook(() => useCharacterLine({ asPlayed: true }))
  expect(result.current).toBe('Witch · Nível 14')
  act(() => useLive.setState({ game: { ...game, elsewhere: true } }))
  expect(result.current).toBe('Lich · Nível 14')
  act(() => useLive.setState({ game: null }))
  expect(result.current).toBe('Lich · Nível 14')
})
