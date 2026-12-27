import {
  readWholeAgentSessionFailureFact,
  type AgentSessionFailureKind,
  type UnreadAgentSessionFailureFact
} from '../../../../shared/agent-session/failures/agent-session-failure'
import {
  ANTIGRAVITY_BUSY,
  ANTIGRAVITY_NO_GEMINI,
  ANTIGRAVITY_SIGNED_OUT,
  ANTIGRAVITY_WENT_AHEAD
} from '../../../../shared/poe2/antigravity'

export type AnswerFailure =
  | 'answerLimit'
  | 'answerSignIn'
  | 'answerNoPlan'
  | 'answerBusy'
  | 'answerVerify'
  | 'answerCountry'
  | 'answerWentAhead'
  | 'answerOtherChat'
  | 'answerNoGemini'
  | 'answerOffline'
  | 'answerTooLong'
  | 'answerElsewhere'
  | 'answerHistoryMissing'
  | 'notInstalled'
  | 'answerFailed'

const BY_KIND: Partial<Record<AgentSessionFailureKind, AnswerFailure>> = {
  usageLimitReached: 'answerLimit',
  notSignedIn: 'answerSignIn',
  contextFull: 'answerTooLong',
  historyTooLarge: 'answerTooLong',
  historyInOtherAccount: 'answerElsewhere',
  savedConversationMissing: 'answerHistoryMissing',
  claudeAccountFolderMissing: 'answerSignIn',
  cliMissing: 'notInstalled'
}

/** The AI's programs only word these in English, for programmers. First match wins. */
const BY_WORDS: readonly (readonly [RegExp, AnswerFailure])[] = [
  [
    /\b(429|402)\b|rate.?limit|too many requests|usage.?limit|hit your .*limit|quota|insufficient.*(credit|balance)/i,
    'answerLimit'
  ],
  [
    /\b401\b|unauthorized|not logged in|\/login|sign(ed)? ?in|authenticat|invalid.*(api key|token)/i,
    'answerSignIn'
  ],
  [
    /\b403\b|\bforbidden\b|permission_error|(does not|doesn't) have access|upgrade your plan/i,
    'answerNoPlan'
  ],
  [/prompt is too long|context (window|length)|maximum context/i, 'answerTooLong'],
  [
    /\b(500|502|503|504|529)\b|overloaded|at capacity|server error|bad gateway|unavailable/i,
    'answerBusy'
  ],
  [
    /ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|connection|unable to connect|network|fetch failed|socket|timed? ?out|stream disconnected/i,
    'answerOffline'
  ]
]

/** What only Antigravity says, whatever kind the program gave it. */
const GEMINI_SAYS: readonly (readonly [string | RegExp, AnswerFailure])[] = [
  [ANTIGRAVITY_WENT_AHEAD, 'answerWentAhead'],
  [ANTIGRAVITY_BUSY, 'answerOtherChat'],
  [ANTIGRAVITY_NO_GEMINI, 'answerNoGemini'],
  [ANTIGRAVITY_SIGNED_OUT, 'answerSignIn'],
  [/\bverification required\b|VALIDATION_REQUIRED/i, 'answerVerify'],
  [
    /unsupported[ _-]?(?:user[ _-]?)?(?:location|country|region)|not (?:currently )?(?:available|supported) in your (?:country|region|location)|user location is not supported/i,
    'answerCountry'
  ]
]

/** Why the AI stopped answering, as the player can act on it. */
export function answerFailure(
  kind: AgentSessionFailureKind | undefined,
  words: string
): AnswerFailure {
  return (
    GEMINI_SAYS.find(([said]) =>
      typeof said === 'string' ? words.includes(said) : said.test(words)
    )?.[1] ??
    (kind && BY_KIND[kind]) ??
    BY_WORDS.find(([pattern]) => pattern.test(words))?.[1] ??
    'answerFailed'
  )
}

/** Waiting or sending again does not help here; the AI's page in the app does. */
export function needsAiPage(failure: AnswerFailure): boolean {
  return (
    failure === 'answerLimit' ||
    failure === 'answerSignIn' ||
    failure === 'answerNoPlan' ||
    failure === 'answerCountry' ||
    failure === 'answerNoGemini' ||
    failure === 'notInstalled'
  )
}

/** This conversation cannot go on, however often the question is sent: only a new one can. */
export function needsNewChat(failure: AnswerFailure): boolean {
  return (
    failure === 'answerElsewhere' ||
    failure === 'answerHistoryMissing' ||
    failure === 'answerTooLong'
  )
}

/** For a question that came back: whether only a new conversation can take it. */
export function sendingAgainIsUseless(why: UnreadAgentSessionFailureFact | undefined): boolean {
  const kind = readWholeAgentSessionFailureFact(why)?.kind
  const failure = kind && BY_KIND[kind]
  return failure !== undefined && needsNewChat(failure)
}
