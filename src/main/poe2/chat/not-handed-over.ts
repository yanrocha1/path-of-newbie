import { agentSessionFailureFact } from '../../../shared/agent-session/failures/agent-session-failure'
import { agentSessionFailureWords } from '../../../shared/agent-session/failures/agent-session-failure-words'
import type { AgentSessionHandoverContext } from '../../native-chat/agent-session-wire/host/structured-agent-session-host-types'

/** A message the app failed to hand over is shown as not sent. It had left the queue, so nothing else
 *  would settle it, and the conversation would wait on it for ever. */
export async function settleNotHandedOver(
  { journal, fence }: Pick<AgentSessionHandoverContext, 'journal' | 'fence'>,
  clientMessageId: string,
  isStillTheirs: boolean,
  error: unknown
): Promise<null> {
  if (!isStillTheirs || journal.isClosed) {
    throw error
  }
  console.error('[poe2] a message was not handed over', error instanceof Error && error.name)
  await journal.resolveDispatch({
    clientMessageId,
    state: 'rejected',
    ...agentSessionFailureWords(agentSessionFailureFact('hostFault'), { surface: 'rejection' }),
    fence
  })
  return null
}
