import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { isAgentChatPermissionMode } from '../../../shared/agent-launch/permissions/agent-chat-permission-values'
import { aiAccess } from './ai-access'

const refused = (why: string): Error => new Error(`Blocked by Path of Newbie IPC policy: ${why}`)

function assertMode(mode: unknown): void {
  if (!isAgentChatPermissionMode(mode)) {
    throw refused('unknown access mode')
  }
  if (mode === 'full-access' && aiAccess()?.state().fullAccessTold !== true) {
    throw refused('full access needs its warning read first')
  }
}

/** Every mode named anywhere in a request, whatever its shape. */
function modesIn(value: unknown, depth = 0): unknown[] {
  if (value === null || typeof value !== 'object' || depth > 8) {
    return []
  }
  return Object.entries(value).flatMap(([key, inner]) =>
    key === AGENT_CHAT_PERMISSION_MODE_OPTION_ID && inner !== undefined
      ? [inner]
      : modesIn(inner, depth + 1)
  )
}

/** The window may change a conversation's mode and nothing else of the AI's own options, and never
 *  reaches full access without the person having read what it means. */
export function assertAccessParams(method: string, params: unknown): void {
  if (method === 'agentSession.setOption') {
    const { key, value }: { key?: unknown; value?: unknown } = Object(params)
    if (key !== AGENT_CHAT_PERMISSION_MODE_OPTION_ID) {
      throw refused('only the access mode may be set this way')
    }
    assertMode(value)
  }
  modesIn(params).forEach(assertMode)
}
