import { agentSessionFailureFact } from '../../../shared/agent-session/failures/agent-session-failure'
import { agentSessionFailureWords } from '../../../shared/agent-session/failures/agent-session-failure-words'
import { ANTIGRAVITY_BUSY } from '../../../shared/poe2/antigravity'
import { isAntigravityAnswering } from './watch'

/** Why this message does not go now, or null: one answer of the account at a time. */
export const antigravityBusy = (session: { spec: { agent: string }; connection: object }) =>
  session.spec.agent === 'antigravity' && isAntigravityAnswering(session.connection)
    ? agentSessionFailureWords(
        agentSessionFailureFact('notDelivered', {
          neverReachedAgent: true,
          detail: { text: ANTIGRAVITY_BUSY, audience: 'person' }
        }),
        { surface: 'rejection', agentName: 'Gemini' }
      )
    : null
