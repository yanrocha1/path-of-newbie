import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import type { AgentSessionHistoryResult } from '../../../../shared/agent-session/agent-session-wire'
import { isStructuredTab } from '../../../../shared/agent-session/view/structured-agent-session-tab'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import type { NativeChatBlock } from '../../../../shared/native-chat/native-chat-types'
import { REPORT_LIMITS, type Poe2ReportMessage } from '../../../../shared/poe2/report'
import { stoppedAnswers } from '../../../../shared/poe2/stopped-answers'
import { aiById } from '../ai/ai-registry'
import { isLearning } from '../../../../shared/poe2/notebook/learning'
import { chatSelection } from '../chat/chat-selection'
import { chatOnScreen, companionTabs } from '../chat/current-chat'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { shownForReport } from './shown-words'

const HISTORY_ROWS = 200

const wordsOf = (blocks: readonly NativeChatBlock[]): string =>
  blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('\n')

/** What was said in the conversation on screen, nothing for a new one. Without the reasoning, the tools or anything else the AI's program keeps. */
export async function readConversation(): Promise<Poe2ReportMessage[]> {
  const { ai } = usePoe2Preferences.getState()
  const { agent } = aiById(ai)
  const chats = companionTabs()
    .filter(isStructuredTab)
    .filter((tab) => tab.agentSessionAgent === agent)
  const chat = chatOnScreen(chats, ai, chatSelection(ai))
  if (!chat) {
    return []
  }
  const target = structuredAgentSessionTargetForHost(
    chat.executionHostId ?? LOCAL_EXECUTION_HOST_ID
  )
  if (!target) {
    throw new Error('the conversation has no host')
  }
  const { page } = await callStructuredAgentSession<AgentSessionHistoryResult>(
    target,
    'agentSession.history',
    { sessionId: chat.entityId, direction: 'tail', limit: HISTORY_ROWS }
  )
  // The app's own reading of the past is made of the notebook, which no report takes.
  if (page.items.some(({ body }) => body.kind === 'message' && isLearning(wordsOf(body.blocks)))) {
    return []
  }
  const stopped = stoppedAnswers(page.items)
  return page.items
    .flatMap(({ itemId, body }): Poe2ReportMessage[] => {
      if (body.kind !== 'message' || (body.role !== 'user' && body.role !== 'assistant')) {
        return []
      }
      return shownForReport(
        body.role === 'user' ? 'person' : 'ai',
        wordsOf(body.blocks),
        stopped.has(itemId)
      )
    })
    .slice(-REPORT_LIMITS.messages)
}
