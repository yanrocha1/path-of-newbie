import type { AgentSessionRefusalReason } from '../../../shared/agent-session/failures/agent-session-refusal-details'
import type { RuntimeRpcResponse } from '../../../shared/remote-runtime/rpc/runtime-rpc-envelope'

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
 *  which Orca's screens take for "maybe it happened". So they take a failed send or create too, so
 *  these get the answer of a host that took nothing: only then the words go back to the field. */
export function refusedReply(method: unknown, error: unknown): RuntimeRpcResponse<unknown> {
  const message = error instanceof Error ? error.message : String(error)
  const reason: AppReason = error instanceof RuleRefusal ? error.reason : 'appRefused'
  const id = 'desktop-ipc'
  const refusal = { code: 'agent_session_operation_invalid', message, details: { reason } }
  if (method !== 'agentSession.send' && method !== 'agentSession.create') {
    return { id, ok: false, error: { code: 'invalid_argument', message, data: { refusal } } }
  }
  const proof = method === 'agentSession.create' ? { createAttemptRefusedBeforeCommit: true } : {}
  const result = { ok: false, refusal: { ...refusal, ...proof } }
  return { id, ok: true, result, _meta: { runtimeId: id } }
}
