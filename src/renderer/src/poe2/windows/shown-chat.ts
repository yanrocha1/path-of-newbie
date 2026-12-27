import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { useAppStore } from '@/store'
import { sendStructuredAgentSessionMessage } from '@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender'
import { getStructuredAgentSessionReadOwner } from '@/components/native-chat/session/structured/read/structured-agent-session-read-owner'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { currentStructuredAgentSessionAnswer } from '../../../../shared/agent-session/requests/structured-agent-session-current-answer'
import { readAnswerBlocks } from '../../../../shared/poe2/answer-blocks'
import { readMarks } from '../../../../shared/poe2/read-marks'
import { stoppedAnswers } from '../../../../shared/poe2/stopped-answers'
import type { GlanceChat } from '../../../../shared/poe2/windows/glance'
import type { AskedQuestion } from '../../../../shared/poe2/windows/question'
import type { QuestionNews } from '../../../../shared/poe2/windows/windows-state'
import { queuedMessageCardText } from '../../../../shared/agent-session/view/structured-agent-session-queued-cards'
import { COMPANION_WORKSPACE_ID } from '../chat/companion-workspace'
import { noteFrom } from '../chat/notebook'
import { useBirth } from './birth'
import { fateOfQuestion, isOnlyAnError, lastProblem, type Fate } from './asked-question'
import { takeCardBack } from './take-card-back'

/** The conversation on the app's screen: the windows show it and ask in it, never in another. */
export type PluggedChat =
  /** A new one that waits for its first message. */
  | { place: 'new' }
  /** Its first message is on the way. Without an `id` it does not exist yet. */
  | { place: 'starting'; question: string | null; id: string | null }
  | { place: 'open'; sessionId: string }
  /** It began with other choices: there to read, not to continue. */
  | { place: 'ended'; sessionId: string }

const NEW_CHAT: PluggedChat = { place: 'new' }
const usePlugged = create<{ chat: PluggedChat }>(() => ({ chat: NEW_CHAT }))

export function plugChat(chat: PluggedChat): () => void {
  usePlugged.setState({ chat })
  return () => {
    if (usePlugged.getState().chat === chat) {
      usePlugged.setState({ chat: NEW_CHAT })
    }
  }
}

/** For the conversation, with what it has on its screen. */
export function usePlugChat(shown: {
  sessionId: string | null
  ended: boolean
  starting: boolean
  question: string | null
}): void {
  const { sessionId, ended, starting, question } = shown
  useEffect(
    () =>
      plugChat(
        starting
          ? { place: 'starting', question, id: sessionId }
          : sessionId
            ? { place: ended ? 'ended' : 'open', sessionId }
            : NEW_CHAT
      ),
    [sessionId, ended, starting, question]
  )
}

const nothing = (): void => {}
const LOCAL = structuredAgentSessionTargetForHost(LOCAL_EXECUTION_HOST_ID) ?? {
  kind: 'local' as const
}

/** Where the conversation of this PC is read, as it comes. */
export const localReader = (sessionId: string) =>
  getStructuredAgentSessionReadOwner(sessionId, LOCAL)

export const localStatusFeed = () => getStructuredAgentSessionStatusFeed(LOCAL)

/** The conversation in front of the person, also one there only to read. */
export const useShownChatId = (): string | null =>
  usePlugged(({ chat }) =>
    'sessionId' in chat ? chat.sessionId : chat.place === 'starting' ? chat.id : null
  )

const NO_CHAT: GlanceChat = {
  status: 'none',
  id: null,
  title: null,
  question: null,
  answer: null,
  problem: null
}

type Reader = ReturnType<typeof getStructuredAgentSessionReadOwner>
type Items = ReturnType<Reader['getSnapshot']>['state']['items']

/** Without the blocks that become cards nor the marks: these windows have neither. */
function plainWords(said: string, items: Items, arriving: boolean): string | null {
  const last = items.findLast(
    ({ body, agentId }) =>
      body.kind === 'message' && body.role === 'assistant' && agentId === undefined
  )
  const stopped = !arriving && last !== undefined && stoppedAnswers(items).has(last.itemId)
  const { text } = readAnswerBlocks(said, arriving, stopped)
  return readMarks(text, { arriving, find: () => null }).text.trim() || null
}

/** Keeps the conversation being read for as long as something here needs it. */
function keepReading(owner: Reader): () => void {
  const release = owner.retain()
  const stop = owner.activate({
    getState: useAppStore.getState,
    subscribeRetryNow: () => nothing,
    showsReplyText: true
  })
  return () => {
    stop()
    release()
  }
}

/** The conversation's last answer, read from where Orca keeps it, so it needs no chat on screen. */
export function useShownChat(): GlanceChat {
  const plugged = usePlugged((state) => state.chat)
  // It exists a moment before the app shows it: from then on it goes by its own number.
  const begun = useBirth(({ birth }) => birth?.id ?? birth?.as ?? null)
  const sessionId = 'sessionId' in plugged ? plugged.sessionId : null
  const owner = useMemo(
    () => (sessionId ? getStructuredAgentSessionReadOwner(sessionId, LOCAL) : null),
    [sessionId]
  )
  const feed = getStructuredAgentSessionStatusFeed(LOCAL)
  useEffect(() => feed.activate(), [feed])
  useEffect(() => {
    return owner ? keepReading(owner) : undefined
  }, [owner])
  const state = useSyncExternalStore(
    useCallback((listener) => owner?.subscribe(listener) ?? nothing, [owner]),
    () => owner?.getSnapshot().state ?? null
  )
  const summary = useSyncExternalStore(
    useCallback(
      (listener) => (sessionId ? feed.subscribeSession(sessionId, listener) : nothing),
      [feed, sessionId]
    ),
    () => (sessionId ? (feed.getSnapshot().get(sessionId) ?? null) : null)
  )
  const title = useAppStore((app) => {
    const tab = sessionId
      ? app.unifiedTabsByWorktree[COMPANION_WORKSPACE_ID]?.find(
          ({ entityId }) => entityId === sessionId
        )
      : undefined
    return tab?.customLabel ?? tab?.label ?? null
  })
  const working = summary?.status === 'working'
  return useMemo((): GlanceChat => {
    if (plugged.place === 'starting') {
      const { id, question } = plugged
      return { ...NO_CHAT, status: 'answering', id: id ?? begun, question }
    }
    if (!sessionId) {
      return NO_CHAT
    }
    const said = state
      ? currentStructuredAgentSessionAnswer(
          state.items,
          working ? state.submissions : [],
          undefined,
          false,
          state.fence
        )
      : ''
    const status =
      plugged.place === 'ended'
        ? 'ended'
        : working
          ? 'answering'
          : summary?.status === 'attention'
            ? 'needs-you'
            : 'idle'
    return {
      status,
      problem: status === 'idle' && state ? lastProblem(state) : null,
      id: sessionId,
      title,
      question: summary?.latestPrompt || null,
      answer:
        state && !isOnlyAnError(state.items, said) ? plainWords(said, state.items, working) : null
    }
  }, [plugged, begun, sessionId, title, state, working, summary])
}

/** Whether some conversation is being answered, or waits in the middle of an answer. One left at a
 *  question of the AI counts only while it is on the screen. */
export function useIsAnswering(): boolean {
  const plugged = usePlugged((state) => state.chat)
  const feed = getStructuredAgentSessionStatusFeed(LOCAL)
  useEffect(() => feed.activate(), [feed])
  const shown = plugged.place === 'open' ? plugged.sessionId : null
  const busy = useSyncExternalStore(
    useCallback((listener) => feed.subscribe(listener), [feed]),
    () =>
      [...feed.getSnapshot()].some(
        ([id, { status }]) => status === 'working' || (status === 'attention' && id === shown)
      )
  )
  return busy || plugged.place === 'starting'
}

/** Waits for the next thing to be known of the question. */
function nextFate(
  owner: Reader,
  known: Fate['is'],
  read: (state: ReturnType<Reader['getSnapshot']>['state']) => Fate
): Promise<Fate> {
  return new Promise((resolve) => {
    let stop = nothing
    const look = (): void => {
      const fate = read(owner.getSnapshot().state)
      if (fate.is !== known && fate.is !== 'waiting') {
        stop()
        resolve(fate)
      }
    }
    stop = owner.subscribe(look)
    look()
  })
}

const sendsOf = (owner: Reader): string[] =>
  owner.getSnapshot().state.submissions.map((entry) => entry.clientMessageId)

/** Tells what becomes of a question that left, until its answer ends. One that failed is first taken
 *  out of the app's queue, so only the small window can send it again. */
async function follow(
  owner: Reader,
  sessionId: string,
  messageId: string,
  tell: (news: QuestionNews) => void,
  past: string[] | null = null
): Promise<void> {
  const stop = keepReading(owner)
  try {
    let known: Fate['is'] = 'waiting'
    for (;;) {
      const fate = await nextFate(owner, known, (state) => fateOfQuestion(state, messageId, past))
      known = fate.is
      if (fate.is !== 'failed') {
        tell(fate.is === 'doubt' ? 'unsure' : 'sent')
        if (fate.is === 'answering') {
          continue
        }
        return
      }
      const sends = sendsOf(owner)
      const card = fate.card ? await takeCardBack(owner, LOCAL, sessionId, fate.card) : 'gone'
      if (card !== 'left' || !fate.card) {
        return tell(card === 'gone' ? fate.why : 'unsure')
      }
      // Sent from the app in the meantime ("Send all"): what counts now is that send.
      past = sends
      known = 'waiting'
      messageId = fate.card
    }
  } finally {
    stop()
  }
}

/** Sends to the conversation on the screen, exactly as the app's own field does, and tells what
 *  becomes of it: the last word may come minutes later. */
export async function askShownChat(
  { text, chat: readIn }: AskedQuestion,
  status: GlanceChat['status'],
  tell: (news: QuestionNews) => void
): Promise<void> {
  // Asked now, not when this was drawn: the person may just have opened another one.
  const { chat } = usePlugged.getState()
  if (chat.place === 'starting') {
    return tell('busy')
  }
  if (chat.place !== 'open') {
    return tell('no-chat')
  }
  const { sessionId } = chat
  if (sessionId !== readIn) {
    return tell('other-chat')
  }
  if (status !== 'idle') {
    return tell('busy')
  }
  const owner = getStructuredAgentSessionReadOwner(sessionId, LOCAL)
  // The app may still hold the same words, from before it was closed or from its own field.
  for (const held of owner.getSnapshot().state.queuedMessages ?? []) {
    if (queuedMessageCardText(held.body).trim() === text) {
      const sends = sendsOf(owner)
      const card = await takeCardBack(owner, LOCAL, sessionId, held.messageId)
      if (card === 'left') {
        tell('waiting')
        return follow(owner, sessionId, held.messageId, tell, sends)
      }
      if (card === 'unsure') {
        return tell('unsure')
      }
    }
  }
  const sent = sendStructuredAgentSessionMessage({
    sessionId,
    target: LOCAL,
    text,
    attachments: [],
    // The small window keeps the words until they are known to have arrived.
    callerKeepsText: true
  })
  const outcome = await sent?.outcome
  if (!sent || (outcome !== 'recorded' && outcome !== 'unconfirmed')) {
    return tell('failed')
  }
  noteFrom(text)
  tell(outcome === 'recorded' ? 'waiting' : 'unsure')
  await follow(owner, sessionId, sent.clientMessageId, tell)
}
