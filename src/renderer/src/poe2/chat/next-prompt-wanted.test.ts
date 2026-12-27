import { expect, it, vi } from 'vitest'
import { createReadOwnerTransport } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner-transport'
import { useNextPromptWanted } from './next-prompt-wanted'

const start = vi.hoisted(() => vi.fn())
vi.mock(
  '@/components/native-chat/session/structured/read/structured-agent-session-read-transport',
  () => ({
    startStructuredAgentSessionReadTransport: (args: { showsPromptSuggestions: boolean }) => {
      start(args.showsPromptSuggestions)
      return { captureHistoryReadGuard: () => () => true, flush: () => {}, dispose: () => {} }
    }
  })
)

/** Whether reading that conversation asks its AI for suggestions, which cost the person requests. */
function asks(sessionId: string, setting?: boolean): boolean {
  createReadOwnerTransport({ kind: 'local' }, sessionId, {
    getSnapshot: () => ({ state: { epoch: 'e' } }),
    getReplyText: () => null,
    commandCredit: { forRun: () => ({}), lost: () => {} }
  } as never).start({
    getState: () => ({ settings: { nativeChatPromptSuggestions: setting } })
  } as never)
  return start.mock.lastCall?.[0]
}

it('reads any conversation without asking for suggestions, but the wanted one', () => {
  expect(asks('one')).toBe(false)
  useNextPromptWanted.setState({ sessionId: 'one' })
  expect([asks('one'), asks('two'), asks('one', false)]).toEqual([true, false, false])
})
