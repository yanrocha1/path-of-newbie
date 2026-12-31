// @vitest-environment happy-dom
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { KeptChat } from './kept-chats'

const SAID: Record<string, string> = {
  ring: 'Procure resistência a dano de frio.',
  bow: 'Use um arco.'
}
vi.mock('@/runtime/native-chat/requests/structured-agent-session-call', () => ({
  callStructuredAgentSession: async (
    _target: unknown,
    method: string,
    { sessionId, query }: { sessionId: string; query: string }
  ) => {
    if (sessionId === 'broken') {
      throw new Error('does not open')
    }
    const text = SAID[sessionId] ?? ''
    return method === 'agentSession.find'
      ? { totalMatches: text.includes(query) ? 1 : 0, match: null }
      : {
          page: {
            items: [
              {
                itemId: sessionId,
                body: { kind: 'message', role: 'assistant', blocks: [{ type: 'text', text }] }
              }
            ]
          }
        }
  }
}))
const { useChatSearch } = await import('./use-chat-search')
afterEach(cleanup)

const chats = ['broken', 'ring', 'bow'].map((entityId) => ({
  tab: { entityId },
  title: `Conversa ${entityId}`
})) as unknown as KeptChat[]

it('finds what was said, also without the accents, and one that does not open stops no other', async () => {
  const { result, rerender } = renderHook(({ query }) => useChatSearch(chats, query), {
    initialProps: { query: '' }
  })
  const found = (): string[] => result.current.found.map(({ tab }) => tab.entityId)
  expect(found()).toEqual(['broken', 'ring', 'bow'])
  rerender({ query: 'resistencia' })
  await waitFor(() => expect(result.current.searching).toBe(false))
  expect(found()).toEqual(['ring'])
  rerender({ query: 'BROKEN' })
  expect(found()).toEqual(['broken'])
})
