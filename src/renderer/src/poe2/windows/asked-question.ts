import type { AgentJournalSubmission } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  readAgentSessionFailureFact,
  type AgentSessionFailureKind
} from '../../../../shared/agent-session/failures/agent-session-failure'
import { agentSessionFailureDetailText } from '../../../../shared/agent-session/failures/agent-session-failure-quoted-detail'
import {
  readAgentJournalTurn,
  readAgentJournalTurnOutcome
} from '../../../../shared/agent-session/lifecycle/records/agent-session-turn-record'
import { agentJournalSubmissionKey } from '../../../../shared/agent-session/journal/agent-session-journal-item-key'
import { agentTurnVerdict } from '../../../../shared/agent-status/lifecycle/agent-turn-outcome'
import { isRootAgentJournalItem } from '../../../../shared/agent-session/journal/agent-session-journal-producer'
import {
  classifyDispatchRejection,
  type DispatchRejectionCategory
} from '../../../../shared/agent-session/requests/structured-agent-session-dispatch-rejection'
import {
  structuredAgentSessionTurnFailure,
  structuredAgentSessionTurnFailureLine
} from '../../../../shared/agent-session/requests/structured-agent-session-turn-failure'
import { structuredAgentSessionTurnReply } from '../../../../shared/agent-session/requests/structured-agent-session-turn-reply'
import { latestStructuredAgentSessionRequest } from '../../../../shared/agent-session/requests/structured-agent-session-latest-request'
import type { StructuredAgentSessionState } from '../../../../shared/agent-session/view/live-read/structured-agent-session-reducer'
import type { AiProblem } from '../../../../shared/poe2/windows/windows-state'
import { answerFailure, needsNewChat, type AnswerFailure } from '../chat/answer-failure'

export type ChatFacts = Pick<
  StructuredAgentSessionState,
  'items' | 'submissions' | 'queuedMessages' | 'queuePause'
>

/** What is known of one question: still on its way, being answered, answered, or not and why.
 *  `card` is the one the app kept in its own queue, from where it could still leave. */
export type Fate =
  | { is: 'waiting' }
  | { is: 'answering' }
  | { is: 'answered' }
  | { is: 'doubt' }
  | { is: 'failed'; why: AiProblem; card?: string }

const WAITING: Fate = { is: 'waiting' }

const BY_ANSWER: Partial<Record<AnswerFailure, AiProblem>> = {
  answerLimit: 'ai-limit',
  answerSignIn: 'ai-sign-in',
  answerOffline: 'ai-offline'
}

/** The same reading as the app's own notice, in the few words that fit the small window. */
function problemOf(
  kind: AgentSessionFailureKind | undefined,
  words: string,
  category?: DispatchRejectionCategory
): AiProblem {
  const failure = answerFailure(kind, words)
  if (needsNewChat(failure)) {
    return 'ai-over'
  }
  const said = BY_ANSWER[failure]
  if (said === 'ai-limit' || said === 'ai-sign-in') {
    return said
  }
  if (kind === 'providerExited' || kind === 'hostStopped') {
    return 'ai-stopped'
  }
  return category === 'startFailed' ? 'ai-not-opened' : (said ?? 'ai-failed')
}

function rejectionProblem(submission: AgentJournalSubmission): AiProblem {
  const fact = readAgentSessionFailureFact(submission.rejection)
  const words = [submission.reason, agentSessionFailureDetailText(fact)].filter(Boolean).join('\n')
  return problemOf(fact?.kind, words, classifyDispatchRejection(submission).category)
}

function turnProblem(items: ChatFacts['items'], turnItemId: string): AiProblem | null {
  const fact = structuredAgentSessionTurnFailure(items, turnItemId)
  const line = structuredAgentSessionTurnFailureLine(items, turnItemId)
  return fact || line
    ? problemOf(fact?.kind, [line, agentSessionFailureDetailText(fact)].filter(Boolean).join('\n'))
    : null
}

/** The AI's program may say its own error as if it were the answer. */
export function isOnlyAnError(items: ChatFacts['items'], said: string): boolean {
  const words = said.trim()
  return (
    /^API Error\b/.test(words) ||
    items.some(({ body }) => body.kind === 'status' && body.tone === 'error' && body.text === words)
  )
}

/** What main writes on a send whose program fell (journal-dispatch-doubt-reasons.ts). Its notice in
 *  the conversation comes a moment later. */
const FELL_FIRST = 'provider_exited_before_acknowledgement'

/** The AI fell before it said it had the question: nothing will answer it, and the app does not
 *  send it again. A send left in doubt for any other reason may still have arrived. */
function lostProblem(
  items: ChatFacts['items'],
  { dispatchState, recovered, reason, submittedAt }: AgentJournalSubmission
): AiProblem | null {
  if (dispatchState !== 'unknown' || !recovered) {
    return null
  }
  const notice = items.findLast(
    (item) =>
      isRootAgentJournalItem(item) &&
      item.body.kind === 'status' &&
      item.observedAt >= submittedAt &&
      readAgentSessionFailureFact(item.body.failure) !== null
  )
  if (notice?.body.kind !== 'status') {
    return reason === FELL_FIRST ? 'ai-stopped' : null
  }
  const fact = readAgentSessionFailureFact(notice.body.failure)
  return problemOf(
    fact?.kind,
    [notice.body.text, agentSessionFailureDetailText(fact)].filter(Boolean).join('\n')
  )
}

/** The turn a send opened: the first of the main conversation asked for since. */
function turnOf(
  items: ChatFacts['items'],
  { answeredInTurn, submittedAt }: AgentJournalSubmission
) {
  for (const item of items) {
    const turn = isRootAgentJournalItem(item) ? readAgentJournalTurn(item.body) : null
    if (
      turn &&
      (item.itemId === answeredInTurn?.turnItemId ||
        (turn.requestedAt ?? turn.startedAt ?? item.observedAt) >= submittedAt)
    ) {
      return { itemId: item.itemId, state: turn.state, outcome: readAgentJournalTurnOutcome(turn) }
    }
  }
  return null
}

/** Null for one that was answered, or that the person stopped. */
function endProblem(
  items: ChatFacts['items'],
  turn: Pick<NonNullable<ReturnType<typeof turnOf>>, 'itemId' | 'state' | 'outcome'>
): AiProblem | null {
  const said = turnProblem(items, turn.itemId)
  if (said) {
    return said
  }
  const verdict = agentTurnVerdict(turn)
  return verdict === 'failure'
    ? 'ai-failed'
    : verdict === 'interruption' || verdict === 'unconfirmed'
      ? 'ai-stopped'
      : null
}

/** Recorded is not answered: the plan's limit, a program that does not open or one that falls are
 *  only known later. `past`, once it left again from its card, are the sends from before: "Send
 *  all" may join several cards in one send, which does not name them. */
export function fateOfQuestion(
  facts: ChatFacts,
  messageId: string,
  past: readonly string[] | null = null
): Fate {
  const { items, submissions } = facts
  const submission = submissions.findLast(
    (entry) =>
      (entry.clientMessageId === messageId ||
        entry.queuedMessageId === messageId ||
        (past && entry.queuedMessageId?.startsWith('queue-batch:'))) &&
      !past?.includes(entry.clientMessageId)
  )
  if (!submission && past) {
    return WAITING
  }
  const cardId = submission?.keptAsQueuedMessageId ?? messageId
  const card = facts.queuedMessages?.find((entry) => entry.messageId === cardId)
  if (card && !submission) {
    const held = card.state !== 'waiting' || card.paused || facts.queuePause
    const { kind } = readAgentSessionFailureFact(card.returnedRejection) ?? {}
    return held
      ? { is: 'failed', why: problemOf(kind, card.returnedReason ?? ''), card: cardId }
      : WAITING
  }
  switch (submission?.dispatchState) {
    case 'rejected':
      return {
        is: 'failed',
        why: rejectionProblem(submission),
        card: submission.keptAsQueuedMessageId ?? submission.queuedMessageId ?? card?.messageId
      }
    case 'unknown': {
      const why = lostProblem(items, submission)
      return why
        ? { is: 'failed', why, card: card?.messageId }
        : submission.recovered
          ? { is: 'doubt' }
          : WAITING
    }
    case 'accepted':
      break
    default:
      return WAITING
  }
  const turn = turnOf(items, submission)
  if (!turn) {
    return WAITING
  }
  if (turn.state !== 'running') {
    const why = endProblem(items, turn)
    return why ? { is: 'failed', why } : { is: 'answered' }
  }
  const { prose } = structuredAgentSessionTurnReply(items, turn.itemId)
  return prose.trim() && !isOnlyAnError(items, prose) ? { is: 'answering' } : WAITING
}

/** Why the conversation's last question has no answer, whoever asked it. */
export function lastProblem({ items, submissions }: ChatFacts): AiProblem | null {
  const last = submissions.at(-1)
  const lost = last && lostProblem(items, last)
  if (lost) {
    return lost
  }
  const request = latestStructuredAgentSessionRequest(items, submissions)
  if (request?.kind === 'refused-send') {
    const refused = submissions.find(
      (entry) =>
        entry.dispatchState === 'rejected' &&
        agentJournalSubmissionKey(entry.clientMessageId) === request.id
    )
    return refused ? rejectionProblem(refused) : 'ai-failed'
  }
  const item =
    request && items.findLast(({ body }) => readAgentJournalTurn(body)?.turnId === request.id)
  return item && request.turnState && request.turnState !== 'running'
    ? endProblem(items, { itemId: item.itemId, state: request.turnState, outcome: request.outcome })
    : null
}
