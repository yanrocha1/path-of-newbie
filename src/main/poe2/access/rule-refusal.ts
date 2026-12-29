import type { AgentSessionRefusalReason } from '../../../shared/agent-session/failures/agent-session-refusal-details'
import type { RuntimeRpcFailure } from '../../../shared/remote-runtime/rpc/runtime-rpc-envelope'

type AppReason = Extract<
  AgentSessionRefusalReason<'agent_session_operation_invalid'>,
  `app${string}`
>

/** A request one of our rules refused before anything ran, with what the screen says of it. */
export class RuleRefusal extends Error {
  constructor(
    why: string,
    readonly reason: AppReason
  ) {
    super(`Blocked by Path of Newbie IPC policy: ${why}`)
  }
}

/** What the window reads as "it did not change, and why". Thrown over IPC it would be only an error,
 *  which Orca's screens take for "maybe it happened". */
export function refusedReply(error: unknown): RuntimeRpcFailure {
  const message = error instanceof Error ? error.message : String(error)
  const reason: AppReason = error instanceof RuleRefusal ? error.reason : 'appRefused'
  return {
    id: 'desktop-ipc',
    ok: false,
    error: {
      code: 'invalid_argument',
      message,
      data: { refusal: { code: 'agent_session_operation_invalid', details: { reason } } }
    }
  }
}
