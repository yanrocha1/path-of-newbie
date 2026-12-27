import { expect, it, vi } from 'vitest'
import { agentJournalSubmissionKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import type { ChatFacts } from '../windows/asked-question'

vi.mock('@/store', () => ({ useAppStore: { getState: () => ({}) } }))
const { isOver, lastQuestion } = await import('./use-follow-up')

const OPENED = 1000
const words = (text: string) => ({
  kind: 'message',
  role: 'user',
  blocks: [{ type: 'text', text }]
})

/** One question that came back, and why. */
function returned(kind: string, submittedAt = OPENED + 1, sent = 'q2'): ChatFacts {
  return {
    items: [{ itemId: agentJournalSubmissionKey('q1'), body: words('Primeira?'), observedAt: 1 }],
    submissions: [
      { clientMessageId: 'q1', dispatchState: 'accepted', submittedAt: 1 },
      {
        clientMessageId: sent,
        dispatchState: 'rejected',
        submittedAt,
        rejection: { kind },
        reason: null,
        keptAsQueuedMessageId: 'card'
      }
    ],
    queuedMessages: [{ messageId: 'card', body: words('E a bota?'), state: 'returned' }],
    queuePause: null
  } as unknown as ChatFacts
}

it('goes on in another conversation only when this one takes no more messages', () => {
  // The AI account changed, the history is gone, or it is too long.
  for (const kind of ['historyInOtherAccount', 'savedConversationMissing', 'contextFull']) {
    expect(isOver(returned(kind), OPENED, false)).toBe(true)
  }
  expect(isOver(returned('usageLimitReached'), OPENED, false)).toBe(false)
})

it('never asks again by itself what was asked before the app opened', () => {
  expect(isOver(returned('contextFull', OPENED - 1), OPENED, false)).toBe(false)
})

it('does not go on again and again when the new one fails at once too', () => {
  const facts = returned('contextFull')
  const only = { ...facts, submissions: facts.submissions.slice(1) }
  expect(isOver(only, OPENED, true)).toBe(false)
  expect(isOver(only, OPENED, false)).toBe(true)
})

it('repeats the question that came back, not the one before it', () => {
  expect(lastQuestion(returned('contextFull'))).toEqual({ text: 'E a bota?', hasPrints: false })
})
