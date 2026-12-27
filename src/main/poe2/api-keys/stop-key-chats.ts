import { providerOfModel, type KeyProviderId } from '../../../shared/poe2/api-keys/providers'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import { getStructuredAgentSessionHost } from '../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { chatOfAccess } from '../access/ai-access'
import { KEY_AGENT } from './key-agent'

/** Closes the programs that hold this provider's key. Their conversations stay. */
export async function stopKeyChats(provider: KeyProviderId): Promise<void> {
  await getStructuredAgentSessionHost()
    ?.sleepWorkspace(FLOATING_TERMINAL_WORKTREE_ID, false, undefined, (sessionId) => {
      const chat = chatOfAccess(sessionId)
      return chat?.provider === KEY_AGENT && providerOfModel(chat.options?.model) === provider
    })
    .catch((error: unknown) =>
      console.error('[poe2] a program with the old key was not closed', (error as Error).name)
    )
}
