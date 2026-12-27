import type { UnreadAgentSessionFailureFact } from '../../../../shared/agent-session/failures/agent-session-failure'
import { sendingAgainIsUseless } from './answer-failure'
import { useChatActions } from './chat-actions'
import { useInsideCompanion } from './companion-surface'

/** Whether a question left unsent can be read or deleted here, but not sent: the conversation
 *  is there to read, or it came back for a reason only a new conversation gets past. */
export function useCannotSend(): (why: UnreadAgentSessionFailureFact | undefined) => boolean {
  const inside = useInsideCompanion()
  const { reading } = useChatActions()
  return (why) => reading !== null || (inside && sendingAgainIsUseless(why))
}
