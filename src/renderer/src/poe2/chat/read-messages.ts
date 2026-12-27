import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type {
  AgentSessionHistoryPage,
  AgentSessionHistoryResult
} from '../../../../shared/agent-session/agent-session-wire'
import type { AgentJournalCursor } from '../../../../shared/agent-session/journal/agent-session-journal-identity'
import { withoutAnswerBlocks } from '../../../../shared/poe2/answer-blocks'
import { withoutAtlasBlock } from '../../../../shared/poe2/atlas/atlas-block'
import { restartWords } from '../../../../shared/poe2/restart-words'
import { withoutMarks } from '../../../../shared/poe2/read-marks'
import { stoppedAnswers } from '../../../../shared/poe2/stopped-answers'

export type SaidMessage = {
  readonly id: string
  readonly from: 'person' | 'ai'
  readonly text: string
}

const HISTORY_ROWS = 200

/** What was said in a conversation that is not on the screen: words alone, without the blocks that
 *  become cards. */
export async function readMessages(sessionId: string): Promise<readonly SaidMessage[]> {
  const { page } = await callStructuredAgentSession<AgentSessionHistoryResult>(
    { kind: 'local' },
    'agentSession.history',
    { sessionId, direction: 'tail', limit: HISTORY_ROWS }
  )
  return saidIn(page)
}

/** What the person wrote in a conversation, the newest first, page by page until `isEnough`. */
export async function readOwnMessages(
  sessionId: string,
  isEnough: (texts: readonly string[]) => boolean
): Promise<readonly string[]> {
  const texts: string[] = []
  let cursor: AgentJournalCursor | undefined
  for (;;) {
    const result: AgentSessionHistoryResult =
      await callStructuredAgentSession<AgentSessionHistoryResult>(
        { kind: 'local' },
        'agentSession.history',
        {
          sessionId,
          ...(cursor ? { direction: 'before', cursor } : { direction: 'tail' }),
          limit: HISTORY_ROWS
        }
      )
    // A reset answers with the newest page again.
    if (cursor && !result.ok) {
      return texts
    }
    const { page } = result
    const own = saidIn(page).flatMap(({ from, text }) => (from === 'person' ? [text] : []))
    texts.push(...own.toReversed())
    const next = page.window.nextCursor
    if (!page.hasOlder || isEnough(texts) || next.sequence === cursor?.sequence) {
      return texts
    }
    cursor = next
  }
}

function saidIn(page: AgentSessionHistoryPage): readonly SaidMessage[] {
  const stopped = stoppedAnswers(page.items)
  return page.items.flatMap(({ itemId, body, agentId }): SaidMessage[] => {
    if (
      body.kind !== 'message' ||
      agentId !== undefined ||
      (body.role !== 'user' && body.role !== 'assistant')
    ) {
      return []
    }
    const written = body.blocks
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('\n')
    const text = (
      body.role === 'user'
        ? withoutAtlasBlock(written)
        : withoutMarks(withoutAnswerBlocks(written, stopped.has(itemId)))
    ).trim()
    // Written by the app in the person's place.
    return text && restartWords('user', text) === null
      ? [{ id: itemId, from: body.role === 'user' ? 'person' : 'ai', text }]
      : []
  })
}
