// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { CompanionChat } from './use-companion-chat'

const mocks = vi.hoisted(() => ({ chat: {} as unknown, plug: vi.fn() }))
vi.mock('./use-companion-chat', () => ({ useCompanionChat: () => mocks.chat }))
vi.mock('../windows/shown-chat', async (load) => ({
  ...(await load<object>()),
  usePlugChat: mocks.plug
}))
vi.mock('./use-chat-list-place', () => ({
  useChatListPlace: () => ({ shown: false, place: 'beside', toggle() {}, closeOver() {} })
}))
vi.mock('./use-follow-up', () => ({ useWatchedChat() {}, lastQuestionOf: () => null }))
vi.mock('./Conversation', () => ({ Conversation: () => null }))
vi.mock('./ChatHistory', () => ({ ChatHistory: () => null }))
vi.mock('./ChatTop', () => ({ ChatTop: () => null }))
vi.mock('../shell/AppNotices', () => ({ AppNotices: () => null }))
vi.mock('./Welcome', () => ({ Welcome: () => null }))
vi.mock('./AccountConnect', () => ({ AccountConnect: () => null }))

const { ChatPanel } = await import('./ChatPanel')
afterEach(cleanup)

const IDLE = { tab: null, status: 'idle', reading: null, opening: null }

it.each([
  ['the open one', { tab: { entityId: 'one' } }, { sessionId: 'one', ended: false }],
  [
    'one that ended',
    { tab: { entityId: 'one' }, reading: { why: 'earlier' } },
    { sessionId: 'one', ended: true }
  ],
  ['none after "New"', {}, { sessionId: null, starting: false }],
  [
    'one on its way',
    { status: 'starting', opening: { text: 'Hi', prints: [] } },
    { starting: true, question: 'Hi' }
  ]
])('tells the small windows which conversation it shows: %s', (_which, chat, told) => {
  mocks.chat = { ...IDLE, ...chat } as unknown as CompanionChat
  render(<ChatPanel header={null} onChooseAi={() => {}} />)
  expect(mocks.plug).toHaveBeenLastCalledWith(expect.objectContaining(told))
})
