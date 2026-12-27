import type { AgentSessionQueuedMessage } from '../../../../shared/agent-session/requests/agent-session-queued-message-wire'

/** The queue of the conversation at work, in the fixtures. */
export const queuePage = (
  sessionId: string,
  queue: readonly string[]
): AgentSessionQueuedMessage[] =>
  sessionId === 'witch'
    ? queue.map((text, at) => ({
        messageId: `queued-${at}`,
        position: at + 1,
        state: 'waiting',
        body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] }
      }))
    : []

/** Those `ended` are at work for a moment first, as in the app. */
export function tellStatuses(
  others: Readonly<Record<string, 'working' | 'ended'>>,
  workspaceId: string,
  tell: (response: unknown) => void,
  /** The last thing the person said. */
  latestPrompt = ''
): void {
  const say = (isEnded: boolean): void => {
    const sessions = Object.entries(others).map(([sessionId, state]) => ({
      sessionId,
      workspaceId,
      agent: 'claude',
      status: isEnded && state === 'ended' ? 'idle' : 'working',
      latestPrompt,
      updatedAt: Date.now()
    }))
    tell({
      ok: true,
      id: '1',
      _meta: { runtimeId: 'here' },
      result: { type: 'snapshot', sessions }
    })
  }
  say(false)
  setTimeout(() => say(true), 600)
}
