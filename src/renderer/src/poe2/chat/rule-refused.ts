import { agentSessionWriteNoticeText } from '@/components/native-chat/messages/notices/agent-session-write-notice-text'
import { StructuredAgentSessionCreateError } from '@/lib/agent-session/launch/structured-agent-session-launch-errors'
import { agentSessionRefusalCauseParts } from '../../../../shared/agent-session/failures/agent-session-refusal-notice'
import { agentSessionRefusalFailure } from '../../../../shared/agent-session/failures/agent-session-write-failure'

/** Which rule of ours refused a new conversation, in words; null when it failed for another reason. */
export function whyRuleRefused(error: unknown): string | null {
  const refusal = error instanceof StructuredAgentSessionCreateError ? error.refusal : undefined
  const reason = refusal?.code === 'agent_session_operation_invalid' && refusal.details?.reason
  // `appRefused` names no choice the person could change.
  return refusal && reason && reason !== 'appRefused' && reason.startsWith('app')
    ? agentSessionWriteNoticeText(
        agentSessionRefusalCauseParts(agentSessionRefusalFailure(refusal))
      )
    : null
}
