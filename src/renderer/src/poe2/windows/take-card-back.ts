import { structuredSessionOperationId } from '@/components/native-chat/session/structured/writes/structured-agent-session-operation-id'
import type { getStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { AgentSessionMutationResult } from '../../../../shared/agent-session/agent-session-wire'
import { structuredAgentSessionPayloadFingerprint } from '../../../../shared/agent-session/lifecycle/operations/structured-agent-session-mutation'
import type { AgentSessionQueuedMessageDeleteResult } from '../../../../shared/agent-session/requests/agent-session-queued-message-wire'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const METHOD = 'agentSession.queuedMessageDelete'
const TRIES = 3
const BETWEEN_TRIES_MS = 700

/** Takes a message out of the app's queue. `gone`: it can no longer leave from there. `left`: it was
 *  sent first. `unsure`: the app did not say. */
export async function takeCardBack(
  owner: Pick<ReturnType<typeof getStructuredAgentSessionReadOwner>, 'getSnapshot'>,
  target: RuntimeClientTarget,
  sessionId: string,
  messageId: string
): Promise<'gone' | 'left' | 'unsure'> {
  for (let turn = 0; turn < TRIES; turn += 1) {
    if (turn > 0) {
      await new Promise((resolve) => setTimeout(resolve, BETWEEN_TRIES_MS))
    }
    // Read again each time: an AI that failed to open leaves the conversation under a new one.
    const { fence } = owner.getSnapshot().state
    if (fence === null) {
      continue
    }
    const fields = { messageId }
    try {
      const result = await callStructuredAgentSession<
        AgentSessionMutationResult<AgentSessionQueuedMessageDeleteResult>
      >(target, METHOD, {
        envelope: {
          sessionId,
          clientOperationId: structuredSessionOperationId(),
          expectedRuntimeFence: fence,
          payloadFingerprint: structuredAgentSessionPayloadFingerprint({
            method: METHOD,
            sessionId,
            fields
          })
        },
        ...fields
      })
      if (result.ok) {
        return !result.value.deleted && result.value.disposition === 'dispatched' ? 'left' : 'gone'
      }
      console.warn('[poe2] the queued question was not taken back', result.refusal.code)
    } catch (error) {
      console.warn('[poe2] the queued question was not taken back', error)
    }
  }
  return 'unsure'
}
