import type { QuestionOutcome } from './windows-state'

export const QUESTION_LIMIT = 4_000

/** What is in the small window's field. Its number stays the same until the question arrives, so
 *  the same question is never sent twice. */
export type OwnQuestion = {
  id: string
  text: string
  /** Where it was written; it leaves for no other place unless the person says so. Null when empty,
   *  or when that is not known. */
  from: QuestionPlace | null
  /** Null while it was not sent. */
  state: 'sending' | QuestionOutcome | null
  /** Its answer had begun, and stopped half way. */
  cut?: true
}

/** The account of an AI that needs one, when nobody is signed in to it. */
export const NO_ACCOUNT = 'nobody'

/** A conversation, the AI that answers in it and the account that AI is using. */
export type QuestionPlace = {
  chat: string
  ai: string
  /** Null while it is not known. */
  account: string | null
}

/** A conversation that takes a second or two to exist goes by a number that begins so. */
export const TO_BE_BORN = 'to-be-born-'
export const isToBeBorn = (chat: string): boolean => chat.startsWith(TO_BE_BORN)

/** The number it went by, and its own from when it exists. */
export type Birth = { as: string; id: string | null }

/** What the app knows of the conversation a kept question came from. */
export type QuestionOrigin = {
  id: string
  title: string | null
  /** `ended`: only to be read again. */
  is: 'open' | 'ended' | 'gone'
}

/** Said when the question was not written for what is on the screen. `account`: the conversation is
 *  the same one, with another account of the AI. */
export type Elsewhere = {
  is: QuestionOrigin['is'] | 'account' | 'unknown'
  title: string | null
  ai: string | null
}

/** What the small window is told of its question. */
export type ShownQuestion = Omit<OwnQuestion, 'from'> & { elsewhere: Elsewhere | null }

/** `chat` is the conversation the window was showing: the question is for no other. `here`: the
 *  person chose to ask in it a question written somewhere else. */
export type AskedQuestion = { id: string; text: string; chat: string; here?: true }

/** As main hands it to the app: also who it is for, as the person may be changing account. */
export type SentQuestion = AskedQuestion & Pick<QuestionPlace, 'ai' | 'account'>

const ID = /^[\w-]{8,80}$/

const refused = (what: string): Error => new Error(`Blocked by Path of Newbie: invalid ${what}`)

export function readId(raw: unknown): string {
  if (typeof raw !== 'string' || !ID.test(raw)) {
    throw refused('number')
  }
  return raw
}

export function readDraft(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > QUESTION_LIMIT) {
    throw refused('text')
  }
  return raw
}

export function readQuestion(raw: unknown): AskedQuestion {
  const { id, text, chat, here } = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >
  const words = readDraft(text).trim()
  if (!words) {
    throw refused('question')
  }
  return {
    id: readId(id),
    text: words,
    chat: readId(chat),
    ...(here === true ? { here } : {})
  }
}

const SHORT_NAME = /^[\w.-]{1,80}$/
const shortName = (raw: unknown): string | null =>
  typeof raw === 'string' && SHORT_NAME.test(raw) ? raw : null

/** Null when there is no conversation, or when it cannot be told which one it is. */
export function readPlace(raw: unknown): QuestionPlace | null {
  const from = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const ai = shortName(from.ai)
  return typeof from.chat === 'string' && ID.test(from.chat) && ai
    ? { chat: from.chat, ai, account: shortName(from.account) }
    : null
}

export function readBirth(raw: unknown): Birth | null {
  const { as, id } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return typeof as === 'string' && ID.test(as) && isToBeBorn(as)
    ? { as, id: typeof id === 'string' && ID.test(id) ? id : null }
    : null
}

const TITLE_LIMIT = 60

export function readOrigin(raw: unknown): QuestionOrigin | null {
  const { id, title, is } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const known = (['open', 'ended', 'gone'] as const).find((entry) => entry === is)
  if (!known || typeof id !== 'string' || !ID.test(id)) {
    return null
  }
  const words = typeof title === 'string' ? title.trim() : ''
  return {
    id,
    title: words.length > TITLE_LIMIT ? `${words.slice(0, TITLE_LIMIT - 1)}…` : words || null,
    is: known
  }
}

export const isSamePlace = (one: QuestionPlace | null, other: QuestionPlace | null): boolean =>
  one !== null &&
  other !== null &&
  one.chat === other.chat &&
  one.ai === other.ai &&
  // One that was never known cannot be told apart, and one of nobody is for whoever signs in.
  (one.account === null || one.account === NO_ACCOUNT || one.account === other.account)

/** Null when the question belongs to what is on the screen, or when there is none. */
export function elsewhere(
  { text, from, state }: OwnQuestion,
  shown: QuestionPlace | null,
  origin: QuestionOrigin | null
): Elsewhere | null {
  if (!text || isSamePlace(from, shown)) {
    return null
  }
  if (!from) {
    return { is: 'unknown', title: null, ai: null }
  }
  if (from.chat === shown?.chat) {
    return { is: 'account', title: null, ai: from.ai }
  }
  if (origin?.id !== from.chat) {
    return { is: 'unknown', title: null, ai: from.ai }
  }
  // Going back to one that cannot go on would help nobody.
  const is = origin.is === 'open' && state === 'ai-over' ? 'ended' : origin.is
  return { is, title: origin.title, ai: from.ai }
}

/** Not known to have failed: sending it again could ask twice. */
export const mayHaveArrived = (state: OwnQuestion['state']): boolean =>
  state === 'sending' || state === 'sent' || state === 'unsure'
