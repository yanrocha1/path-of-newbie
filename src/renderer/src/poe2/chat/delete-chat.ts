import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { deleteNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-removal'
import { structuredAgentSessionDraftScopeKey } from '@/components/native-chat/drafts/native-chat-draft-scope'
import { useAppStore } from '@/store'
import type { OrcaChatDeleteResult } from '../../../../shared/agent-session/chat-deletion/orca-chat-delete'
import { setAttachedFiles } from './compose/attached-files'
import { setPrints } from './compose/prints'
import type { KeptChat } from './kept-chats'

/** True once the program that keeps the conversation let go of it. */
export const deleteChat = ({ tab }: Pick<KeptChat, 'tab'>): Promise<boolean> =>
  deleteSession(tab.entityId, tab.id)

export async function deleteSession(sessionId: string, tabId?: string): Promise<boolean> {
  try {
    const result = await callStructuredAgentSession<OrcaChatDeleteResult>(
      { kind: 'local' },
      'agentSession.delete',
      { sessionId }
    )
    if (result.outcome !== 'deleted' && result.reason !== 'not-found') {
      return false
    }
    if (tabId !== undefined) {
      useAppStore.getState().closeUnifiedTab(tabId)
    }
    // What was being written in it goes with it.
    const scope = structuredAgentSessionDraftScopeKey(sessionId)
    deleteNativeChatComposerDraft(scope)
    setPrints(scope, [])
    setAttachedFiles(scope, [])
    return true
  } catch (error) {
    console.error('[poe2] the conversation was not deleted', error)
    return false
  }
}

/** One at a time, going on past one that would not go. True when none is left. */
export async function deleteChats(chats: readonly Pick<KeptChat, 'tab'>[]): Promise<boolean> {
  let all = true
  for (const chat of chats) {
    all = (await deleteChat(chat)) && all
  }
  return all
}
