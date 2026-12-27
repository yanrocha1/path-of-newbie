// @vitest-environment happy-dom
import { act, cleanup, render, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AIS, type AiId } from '../ai/ai-registry'
import { useAccountsState } from '../accounts/accounts-store'
import { useCopiedItem } from '../copied-item/copied-item-store'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { DEFAULTS } from '../preferences/saved-preferences'
import { fitNextPrompt, QuestionOverField, useSuggestedNext } from './next-prompt'
import { useNextPromptWanted, wantsNextPrompt } from './next-prompt-wanted'

const { resync, chat } = vi.hoisted(() => ({ resync: vi.fn(), chat: { visible: true } }))
vi.mock('../windows/shown-chat', () => ({
  localReader: (id: string) => ({ resync: () => resync(id) })
}))
vi.mock('../shell/use-chat-visible', () => ({ useChatVisible: () => chat.visible }))

type Shown = Parameters<typeof useSuggestedNext>[0]
let ids = 0
const ofAi = (id: AiId) => AIS.find((ai) => ai.id === id)
const show = (props: Partial<Shown> = {}) => {
  const first: Shown = {
    sessionId: 'one',
    ai: ofAi('claude'),
    suggestion: { id: `s${(ids += 1)}`, text: 'E as botas?' },
    isOpen: true,
    isBusy: false,
    ...props
  }
  const view = renderHook((now: Shown) => useSuggestedNext(now), { initialProps: first })
  return {
    text: () => view.result.current?.text,
    change: (next: Partial<Shown>) => view.rerender({ ...first, ...next }),
    leave: view.unmount,
    first
  }
}
const used = (usedPercent: number | null): void => {
  const window = { usedPercent, resetsAt: null }
  useAccountsState.setState({
    state: {
      accounts: (['claude', 'chatgpt'] as const).map((ai) => ({
        ai,
        active: true,
        limits: { fiveHours: window, week: null }
      }))
    }
  } as never)
}

beforeEach(() => {
  resync.mockClear()
  chat.visible = true
  usePoe2Preferences.setState({ ...DEFAULTS })
  useAccountsState.setState({ state: null })
  useCopiedItem.setState({ state: null })
  useLive.setState({ state: null })
})
afterEach(cleanup)

it('asks for suggestions only for the open conversation on the screen, with who has them', () => {
  const { text, change, leave } = show()
  expect(text()).toBe('E as botas?')
  expect(wantsNextPrompt('one')).toBe(true)
  expect(wantsNextPrompt('two')).toBe(false)
  expect(resync).toHaveBeenLastCalledWith('one')
  change({ isOpen: false })
  expect(wantsNextPrompt('one')).toBe(false)
  change({ sessionId: 'two' })
  expect(wantsNextPrompt('two')).toBe(true)
  leave()
  expect(useNextPromptWanted.getState().sessionId).toBeNull()
  expect(resync).toHaveBeenLastCalledWith('two')

  for (const ai of AIS) {
    const other = show({ ai })
    expect(wantsNextPrompt('one'), ai.id).toBe(['claude', 'chatgpt'].includes(ai.id))
    other.leave()
  }
  chat.visible = false
  show()
  expect(wantsNextPrompt('one')).toBe(false)
})

it('is off with the switch and near the end of the limit, and on while the limit is not known', () => {
  const { text } = show()
  act(() => used(89))
  expect(text()).toBe('E as botas?')
  act(() => used(90))
  expect([text(), wantsNextPrompt('one')]).toEqual([undefined, false])
  act(() => used(null))
  expect(text()).toBe('E as botas?')
  act(() => usePoe2Preferences.setState({ suggestsNext: false }))
  expect([text(), wantsNextPrompt('one')]).toEqual([undefined, false])
})

it('waits while something else has the field', () => {
  const { text, change } = show()
  change({ isBusy: true })
  expect(text()).toBeUndefined()
  change({ isBusy: false })
  expect(text()).toBe('E as botas?')
  const question = render(<QuestionOverField />)
  expect(text()).toBeUndefined()
  question.unmount()
  expect(text()).toBe('E as botas?')
  act(() => useCopiedItem.setState({ state: { card: { id: 'item' } } } as never))
  expect(text()).toBeUndefined()
})

it('never comes back after another conversation, build or character', () => {
  const build = show()
  const chatBuilds = { ...DEFAULTS.chatBuilds, current: 'mine' }
  act(() => usePoe2Preferences.setState({ character: 'build', chatBuilds }))
  expect(build.text()).toBeUndefined()
  act(() => usePoe2Preferences.setState({ character: 'none' }))
  expect(build.text()).toBeUndefined()
  build.change({ suggestion: { id: 'newer', text: 'E o anel?' } })
  expect(build.text()).toBe('E o anel?')
  act(() => useLive.setState({ state: { characters: [{ id: 'other' }] } } as never))
  expect(build.text()).toBeUndefined()
  build.leave()

  const left = show()
  left.leave()
  expect(show({ suggestion: left.first.suggestion }).text()).toBeUndefined()
})

it('shows one short line, and no name of the story to who asked for none', () => {
  expect(fitNextPrompt(' E as botas? ', false)).toBe('E as botas?')
  expect(fitNextPrompt('Como venço o Count Geonor?', false)).toBeNull()
  expect(fitNextPrompt('Como venço o Count Geonor?', true)).toBe('Como venço o Count Geonor?')
  expect(fitNextPrompt('uma\nduas', true)).toBeNull()
  expect(fitNextPrompt('a'.repeat(161), true)).toBeNull()
  expect(fitNextPrompt('  ', true)).toBeNull()
})
