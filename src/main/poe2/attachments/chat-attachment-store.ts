import type { OrcaRuntimeService } from '../../runtime/orca-runtime'
import type { AgentSessionAttachmentStore } from '../../native-chat/agent-session-attachments/agent-session-attachment-store'

/** Orca's own store of what goes in a conversation, once what keeps the conversations is up. */
export const chatAttachmentStoreOf =
  (runtime: Pick<OrcaRuntimeService, 'ensureStructuredAgentSessionHost'>) =>
  async (): Promise<AgentSessionAttachmentStore | null> => {
    const [{ ensureStructuredAgentSessionHostUnlessRefused }, { getAgentSessionAttachmentStore }] =
      await Promise.all([
        import('../../runtime/agent-session/installation/structured-agent-session-host-refusal'),
        import('../../native-chat/agent-session-attachments/agent-session-attachment-store-registry')
      ])
    await ensureStructuredAgentSessionHostUnlessRefused(() =>
      runtime.ensureStructuredAgentSessionHost()
    )
    return getAgentSessionAttachmentStore()
  }
