import { useEffect, useEffectEvent } from 'react'
import { getStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { agentJournalSubmissionKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import { keyWithSpoilers } from '../../../../shared/poe2/companion-choices'
import { updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { fateOfQuestion, type ChatFacts } from '../windows/asked-question'

const LOCAL = structuredAgentSessionTargetForHost(LOCAL_EXECUTION_HOST_ID) ?? {
  kind: 'local' as const
}
/** What was asked before is not asked again by itself: the person may no longer want it. */
const OPENED_AT = Date.now()
const followed = new Set<string>()

export type LastQuestion = { text: string; hasPrints: boolean }

/** What the person asked last here, for the conversation that goes on from this one. A question that
 *  came back is on a card, not among the messages. */
export function lastQuestion({
  items,
  submissions,
  queuedMessages
}: ChatFacts): LastQuestion | null {
  const last = submissions.at(-1)
  const cardId = last?.keptAsQueuedMessageId ?? last?.queuedMessageId
  const sentAs = last && agentJournalSubmissionKey(last.clientMessageId)
  const body =
    queuedMessages?.find(({ messageId }) => messageId === cardId)?.body ??
    items.find(({ itemId }) => itemId === sentAs || itemId === last?.providerItemId)?.body ??
    items.findLast(({ body: one }) => one.kind === 'message' && one.role === 'user')?.body
  if (body?.kind !== 'message' || body.role !== 'user' || body.command) {
    return null
  }
  const text = body.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : []))
  return {
    text: text.join('\n').trim(),
    hasPrints: body.blocks.some((block) => block.type === 'image-ref')
  }
}

export const lastQuestionOf = (sessionId: string): LastQuestion | null =>
  lastQuestion(getStructuredAgentSessionReadOwner(sessionId, LOCAL).getSnapshot().state)

/** Whether the question just asked here can only be answered in a conversation that follows. One
 *  that already follows another and never answered would only fail again. */
export function isOver(facts: ChatFacts, openedAt: number, isFollowing: boolean): boolean {
  const last = facts.submissions.at(-1)
  if (
    last === undefined ||
    last.submittedAt < openedAt ||
    (isFollowing && facts.submissions.length === 1)
  ) {
    return false
  }
  const fate = fateOfQuestion(facts, last.clientMessageId)
  return fate.is === 'failed' && fate.why === 'ai-over'
}

/** Watches the conversation on the screen: marks one that hears spoilers, and tells once when it
 *  cannot take another message, so it goes on in a new one without the person doing anything. */
export function useWatchedChat(sessionId: string | null, onOver: (q: LastQuestion) => void): void {
  const look = useEffectEvent((id: string, facts: ChatFacts): void => {
    const { spoilers, chats, chatFollows } = usePoe2Preferences.getState()
    const key = chats[id]
    const last = facts.submissions.at(-1)
    if (spoilers && key !== undefined && last && last.submittedAt >= OPENED_AT) {
      const heard = keyWithSpoilers(key)
      if (heard !== key) {
        updatePreferences({ chats: { ...chats, [id]: heard } })
      }
    }
    if (!followed.has(id) && isOver(facts, OPENED_AT, chatFollows[id] !== undefined)) {
      const question = lastQuestion(facts)
      if (question?.text) {
        followed.add(id)
        onOver(question)
      }
    }
  })
  useEffect(() => {
    if (sessionId === null) {
      return
    }
    const owner = getStructuredAgentSessionReadOwner(sessionId, LOCAL)
    const read = (): void => look(sessionId, owner.getSnapshot().state)
    read()
    return owner.subscribe(read)
  }, [sessionId])
}
