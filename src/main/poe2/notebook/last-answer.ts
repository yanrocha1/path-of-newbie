import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'

const LAST_ROWS = 40

/** What the AI said last in a conversation, before the person's newest message; empty when it cannot be
 *  read. */
export async function lastAnswerOf(sessionId: string): Promise<string> {
  const host = getStructuredAgentSessionHost()
  const items = (
    await host?.history({ sessionId, direction: 'tail', limit: LAST_ROWS }, 'own-agent')
  )?.page.items
  const said = (items ?? []).flatMap(({ body, agentId }) =>
    body.kind === 'message' && agentId === undefined
      ? [
          {
            role: body.role,
            text: body.blocks.flatMap((one) => (one.type === 'text' ? [one.text] : [])).join('\n')
          }
        ]
      : []
  )
  const newest = said.findLastIndex(({ role }) => role === 'user')
  return said.slice(0, Math.max(0, newest)).findLast(({ role }) => role === 'assistant')?.text ?? ''
}
