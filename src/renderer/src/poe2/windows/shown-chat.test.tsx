// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type State = Record<'items' | 'submissions' | 'queuedMessages', object[]> & { fence: number }
const { send, call, reader } = vi.hoisted(() => {
  const listeners = new Set<() => void>()
  const reader = {
    state: null as unknown as State,
    listeners,
    become(next: Partial<State>): void {
      reader.state = { ...reader.state, ...next }
      listeners.forEach((listener) => listener())
    }
  }
  return { send: vi.fn(), call: vi.fn(), reader }
})
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: call
}))
vi.mock(
  '@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender',
  () => ({ sendStructuredAgentSessionMessage: send })
)
vi.mock(
  '@/components/native-chat/session/structured/read/structured-agent-session-read-owner',
  () => ({
    getStructuredAgentSessionReadOwner: () => ({
      retain: () => () => {},
      activate: () => () => {},
      subscribe: (listener: () => void) => {
        reader.listeners.add(listener)
        return () => reader.listeners.delete(listener)
      },
      getSnapshot: () => reader
    })
  })
)
vi.mock('@/runtime/native-chat/status/structured-agent-session-status-feed', () => {
  const summaries = new Map()
  const feed = {
    activate: () => () => {},
    subscribeSession: () => () => {},
    getSnapshot: () => summaries
  }
  return { getStructuredAgentSessionStatusFeed: () => feed }
})
const app = {
  unifiedTabsByWorktree: {
    'global-floating-terminal': [{ entityId: 'chat-one', label: 'Anel de fogo' }]
  }
}
vi.mock('@/store', () => ({
  useAppStore: Object.assign((read: (state: typeof app) => unknown) => read(app), {
    getState: () => app
  })
}))

const { askShownChat, usePlugChat, useShownChat } = await import('./shown-chat')
const { conversationBegins, conversationExists, useBirth } = await import('./birth')

type Shown = Parameters<typeof usePlugChat>[0]
const OPEN: Shown = { sessionId: 'chat-one', ended: false, starting: false, question: null }
const question = { id: 'question-1', text: 'And now?', chat: 'chat-one' }

/** The app's conversation and the small windows, side by side. */
const show = (first: Shown) =>
  renderHook(
    (shown: Shown) => {
      usePlugChat(shown)
      return useShownChat()
    },
    { initialProps: first }
  )

const news: string[] = []
const ask = (status: Parameters<typeof askShownChat>[1] = 'idle'): Promise<void> =>
  askShownChat(question, status, (told) => void news.push(told))
const submission = (more: object) => ({
  clientMessageId: 'send-1',
  dispatchState: 'accepted',
  reason: null,
  submittedAt: 1000,
  ...more
})
const REFUSED = submission({ dispatchState: 'rejected', keptAsQueuedMessageId: 'card-1' })
const CARD = {
  messageId: 'card-1',
  state: 'returned',
  body: { blocks: [{ type: 'text', text: 'And now?' }] }
}
const answeredTurn = {
  itemId: 'turn-1',
  observedAt: 1001,
  body: { kind: 'turn', turnId: 't1', state: 'completed', outcome: 'success', requestedAt: 1000 }
}
const deleted = (value: object) => call.mockResolvedValue({ ok: true, value })

beforeEach(() => {
  news.length = 0
  reader.listeners.clear()
  reader.state = { items: [], submissions: [], queuedMessages: [], fence: 1 }
  call.mockReset()
  send
    .mockReset()
    .mockReturnValue({ clientMessageId: 'send-1', outcome: Promise.resolve('recorded') })
})
afterEach(cleanup)

it('asks in the conversation on the screen', async () => {
  const { result } = show(OPEN)
  expect(result.current).toMatchObject({ status: 'idle', id: 'chat-one', title: 'Anel de fogo' })
  const asked = ask()
  await vi.waitFor(() => expect(news).toEqual(['waiting']))
  reader.become({ submissions: [submission({})], items: [answeredTurn] })
  await asked
  expect(news).toEqual(['waiting', 'sent'])
  expect(send).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ sessionId: 'chat-one', text: 'And now?' })
  )
})

it('leaves the old conversation as soon as a new one is opened', async () => {
  const { result, rerender } = show(OPEN)
  rerender({ ...OPEN, sessionId: null })
  expect(result.current).toEqual({
    status: 'none',
    id: null,
    title: null,
    question: null,
    answer: null,
    problem: null
  })
  await ask()
  expect(news.at(-1)).toBe('no-chat')
  expect(send).not.toHaveBeenCalled()
})

it('only shows one that ended', async () => {
  const { result } = show({ ...OPEN, ended: true })
  expect(result.current).toMatchObject({ status: 'ended', id: 'chat-one' })
  await ask()
  expect(news.at(-1)).toBe('no-chat')
  expect(send).not.toHaveBeenCalled()
})

it('does not take to another conversation what was typed under this one', async () => {
  const { rerender } = show(OPEN)
  rerender({ ...OPEN, sessionId: 'chat-two' })
  await ask()
  expect(news.at(-1)).toBe('other-chat')
  expect(send).not.toHaveBeenCalled()
})

it('waits while the first message is on its way or an answer is being written', async () => {
  const { result, rerender } = show({ ...OPEN, starting: true })
  expect(result.current).toMatchObject({ status: 'answering', id: 'chat-one' })
  await ask()
  expect(news.at(-1)).toBe('busy')
  rerender(OPEN)
  await ask('answering')
  expect(news.at(-1)).toBe('busy')
  expect(send).not.toHaveBeenCalled()
})

it('shows a new conversation by a number of its own until it exists', () => {
  const { result, rerender } = show({ ...OPEN, sessionId: null })
  expect(result.current).toMatchObject({ status: 'none', id: null })
  act(() => conversationBegins())
  const as = useBirth.getState().birth?.as
  rerender({ ...OPEN, sessionId: null, starting: true })
  expect(as).toMatch(/^to-be-born-/)
  expect(result.current).toMatchObject({ status: 'answering', id: as })
  act(() => conversationExists('chat-one'))
  // At once, or for a moment what was typed would seem to be from another one.
  expect(result.current.id).toBe('chat-one')
  rerender({ ...OPEN, starting: true })
  expect(result.current.id).toBe('chat-one')
  expect(useBirth.getState().birth).toEqual({ as, id: 'chat-one' })
})

it('takes a question that failed out of the queue, so "Send all" cannot send it again', async () => {
  show(OPEN)
  deleted({ messageId: 'card-1', deleted: true })
  const asked = ask()
  await vi.waitFor(() => expect(news).toEqual(['waiting']))
  reader.become({ submissions: [REFUSED], queuedMessages: [CARD] })
  await asked
  expect(call).toHaveBeenCalledExactlyOnceWith(
    expect.anything(),
    'agentSession.queuedMessageDelete',
    expect.objectContaining({ messageId: 'card-1' })
  )
  expect(news).toEqual(['waiting', 'ai-failed'])
  expect(send).toHaveBeenCalledOnce()
})

it('follows the one "Send all" sent first, instead of offering to send it again', async () => {
  show(OPEN)
  deleted({ messageId: 'card-1', deleted: false, disposition: 'dispatched' })
  const asked = ask()
  await vi.waitFor(() => expect(news).toEqual(['waiting']))
  reader.become({ submissions: [REFUSED], queuedMessages: [CARD] })
  await vi.waitFor(() => expect(call).toHaveBeenCalledOnce())
  const all = submission({ clientMessageId: 'all', queuedMessageId: 'queue-batch:all' })
  reader.become({ submissions: [REFUSED, all], queuedMessages: [], items: [answeredTurn] })
  await asked
  expect(news).toEqual(['waiting', 'sent'])
  expect(send).toHaveBeenCalledOnce()
})

it('does not say it failed while the app may still send it', async () => {
  vi.useFakeTimers()
  show(OPEN)
  call.mockRejectedValue(new Error('gone'))
  const asked = ask()
  await vi.advanceTimersByTimeAsync(0)
  reader.become({ submissions: [REFUSED], queuedMessages: [CARD] })
  await vi.advanceTimersByTimeAsync(5000)
  await asked
  vi.useRealTimers()
  expect(news).toEqual(['waiting', 'unsure'])
})

it('takes back the same words the app still holds before sending them', async () => {
  show(OPEN)
  reader.become({ queuedMessages: [CARD] })
  deleted({ messageId: 'card-1', deleted: true })
  const asked = ask()
  await vi.waitFor(() => expect(send).toHaveBeenCalledOnce())
  expect(call).toHaveBeenCalledOnce()
  reader.become({ queuedMessages: [], submissions: [submission({})], items: [answeredTurn] })
  await asked
  expect(news.at(-1)).toBe('sent')
})

it('says when the answer stops half way', async () => {
  show(OPEN)
  const asked = ask()
  await vi.waitFor(() => expect(news).toEqual(['waiting']))
  const running = {
    ...answeredTurn,
    body: { kind: 'turn', turnId: 't1', state: 'running', requestedAt: 1000 }
  }
  const words = {
    itemId: 'a',
    observedAt: 1002,
    turnScope: { kind: 'turn', turnItemId: 'turn-1' },
    body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text: 'Well' }] }
  }
  reader.become({ submissions: [submission({})], items: [running, words] })
  await vi.waitFor(() => expect(news.at(-1)).toBe('sent'))
  reader.become({
    items: [{ ...running, body: { ...running.body, state: 'interrupted' } }, words]
  })
  await asked
  expect(news).toEqual(['waiting', 'sent', 'ai-stopped'])
})

const STEPS = '```poe2-atlas\n{"tree":1,"steps":[{"point":101,"reason":"Secret Place"}]}\n```'
const said = (text: string) => ({
  itemId: 'answer-1',
  sequence: 2,
  observedAt: 1002,
  turnScope: { kind: 'turn', turnItemId: 'turn-1' },
  body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] }
})

it.each([
  ['whole', STEPS, answeredTurn.body],
  [
    'cut by a stop',
    STEPS.slice(0, 60),
    { ...answeredTurn.body, state: 'interrupted', outcome: 'cancellation' }
  ]
])('never shows the block of a card, %s', (_how, block, body) => {
  reader.state = {
    ...reader.state,
    items: [{ ...answeredTurn, body }, said(`Try this.\n\n${block}`)]
  }
  expect(show(OPEN).result.current.answer).toBe('Try this.')
})
