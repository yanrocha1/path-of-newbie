// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type {
  AgentJournalItemBody,
  AgentJournalRenderItem
} from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { useTakingLong } from './use-taking-long'

type Reader = { items: AgentJournalRenderItem[]; tell: () => void }
const reader = vi.hoisted((): Reader => ({ items: [], tell: () => {} }))
vi.mock('../windows/shown-chat', () => ({
  localReader: () => ({
    getSnapshot: () => ({ state: { items: reader.items } }),
    subscribe: (listener: () => void) => {
      reader.tell = listener
      return () => {}
    }
  })
}))

const MINUTE = 60_000
/** The row takes the place of the one with the same name, as in the conversation. */
const comes = (itemId: string, body: AgentJournalItemBody): void => {
  const item: AgentJournalRenderItem = { itemId, revision: 1, sequence: 1, observedAt: 0, body }
  const others = reader.items.filter((one) => one.itemId !== itemId)
  reader.items = [...others, item]
  act(() => reader.tell())
}
const says = (text: string): AgentJournalItemBody => ({
  kind: 'message',
  role: 'assistant',
  blocks: [{ type: 'text', text }]
})
const tool = (state: 'running' | 'completed'): AgentJournalItemBody => ({
  kind: 'tool-call',
  name: 'calculate',
  input: {},
  state
})
const asks = (state: 'pending' | 'resolved'): AgentJournalItemBody => ({
  kind: 'approval',
  title: 'May I?',
  detail: null,
  options: [],
  resolution: { state, selectedOptionId: null, resolvedBy: null, resolvedAt: null }
})
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const answer = () =>
  renderHook(({ working }) => useTakingLong(working, 'chat'), {
    initialProps: { working: true }
  })

beforeEach(() => {
  vi.useFakeTimers()
  reader.items = []
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('says nothing of a long answer that keeps coming', () => {
  const { result } = answer()
  for (let minute = 0; minute < 20; minute += 2) {
    pass(2 * MINUTE)
    expect(result.current).toBe(false)
    comes('answer', says(`word ${minute}`))
  }
})

it('speaks after three minutes of silence, and not after two', () => {
  const { result } = answer()
  comes('answer', says('It began'))
  pass(2 * MINUTE)
  expect(result.current).toBe(false)
  pass(MINUTE - 1)
  expect(result.current).toBe(false)
  pass(1)
  expect(result.current).toBe(true)
})

it('goes away with the next news, and begins to count again', () => {
  const { result } = answer()
  pass(3 * MINUTE)
  expect(result.current).toBe(true)
  comes('answer', says('Here'))
  expect(result.current).toBe(false)
  pass(3 * MINUTE)
  expect(result.current).toBe(true)
})

it.each([
  ['a tool is at work', tool('running'), tool('completed')],
  ['the person has a question to answer', asks('pending'), asks('resolved')]
])('does not count while %s', (_when, begins, ends) => {
  const { result } = answer()
  pass(2 * MINUTE)
  comes('row', begins)
  pass(30 * MINUTE)
  expect(result.current).toBe(false)
  comes('row', ends)
  pass(3 * MINUTE - 1)
  expect(result.current).toBe(false)
  pass(1)
  expect(result.current).toBe(true)
})

it('takes no row of the program itself for news, and ends with the answer', () => {
  const { result, rerender } = answer()
  pass(2 * MINUTE)
  comes('state', { kind: 'status', text: 'Trying again' })
  pass(MINUTE)
  expect(result.current).toBe(true)
  rerender({ working: false })
  expect(result.current).toBe(false)
})
