import type { TextKey } from '../i18n/use-text'
import type { ProgramRefusal } from './program-refused'

export type SignInState =
  | 'idle'
  | 'connecting'
  | 'cancelled'
  | 'timedOut'
  | 'codeRefused'
  | 'unidentified'
  | 'verify'
  | 'country'
  | 'ineligible'
  | 'notApart'
  | 'failed'

export type AccountNotice =
  | 'none'
  | 'connecting'
  | 'notInstalled'
  | ProgramRefusal
  | 'offline'
  | 'signInCancelled'
  | 'signInTimedOut'
  | 'signInFailed'
  | 'signInCodeRefused'
  | 'signInUnidentified'
  | 'signInVerify'
  | 'signInCountry'
  | 'signInIneligible'
  | 'signInNotApart'
  | 'signedOut'
  | 'signInExpired'
  | 'limitReached'

/** What went wrong with the sign-in, above the button that tries again. */
export const SIGN_IN_PROBLEMS: Partial<Record<AccountNotice, TextKey>> = {
  signInCancelled: 'signInCancelled',
  signInTimedOut: 'signInTimedOut',
  signInFailed: 'signInFailed',
  signInCodeRefused: 'signInCodeRefused',
  signInUnidentified: 'signInUnidentified',
  signInVerify: 'signInVerify',
  signInCountry: 'signInCountry',
  signInIneligible: 'signInIneligible',
  signInNotApart: 'signInNotApart',
  signInExpired: 'signInExpired'
}

export type AccountFacts = {
  /** Null while unknown: an unknown is never told to the player as a problem. */
  installed: boolean | null
  /** Why the AI's program could not open a conversation; null when it was not refused. */
  refused: ProgramRefusal | null
  online: boolean
  signIn: SignInState
  /** Whether the AI's own program holds a login. Null while unknown. */
  signedIn: boolean | null
  /** A saved account whose login no longer works. */
  expired: boolean
  /** What the AI said is used of the tightest window; null when it said nothing. */
  usedPercent: number | null
}

const SIGN_IN_ENDS = {
  cancelled: 'signInCancelled',
  timedOut: 'signInTimedOut',
  codeRefused: 'signInCodeRefused',
  unidentified: 'signInUnidentified',
  verify: 'signInVerify',
  country: 'signInCountry',
  ineligible: 'signInIneligible',
  notApart: 'signInNotApart',
  failed: 'signInFailed'
} as const

/** Whether the person is known to be in; an unknown login is not one. */
export function isSignedIn(facts: AccountFacts): boolean {
  return !facts.expired && facts.signedIn === true
}

/** The one problem to show, the first that has to be solved. */
export function accountNotice(facts: AccountFacts): AccountNotice {
  if (facts.signIn === 'connecting') {
    return 'connecting'
  }
  if (facts.installed === false) {
    return 'notInstalled'
  }
  if (facts.refused) {
    return facts.refused
  }
  if (!facts.online) {
    return 'offline'
  }
  if (facts.signIn !== 'idle') {
    return SIGN_IN_ENDS[facts.signIn]
  }
  if (facts.expired) {
    return 'signInExpired'
  }
  if (facts.signedIn === false) {
    return 'signedOut'
  }
  return (facts.usedPercent ?? 0) >= 100 ? 'limitReached' : 'none'
}

const STOPS_SENDING = {
  connecting: 'waitSignIn',
  notInstalled: 'waitConnector',
  outdated: 'waitUpdate',
  tooNew: 'waitRefused',
  wontStart: 'waitRefused',
  signedOut: 'waitAccount'
} as const satisfies Partial<Record<AccountNotice, TextKey>>

/** Why sending would only fail, in one line for whoever tries; null when it may work. An expired
 *  login or a limit may be an old reading, so those still send. */
export function whyNotSend(notice: AccountNotice, online: boolean): TextKey | null {
  // First the connector: without internet too, it is the step the screen shows.
  const missing =
    notice in STOPS_SENDING ? STOPS_SENDING[notice as keyof typeof STOPS_SENDING] : null
  return missing ?? (online ? null : 'waitOnline')
}

/** What only Google's sign-in says, in the fixed sentences of main/poe2/antigravity/login.ts. */
const GOOGLE_SAYS: readonly (readonly [
  RegExp,
  Exclude<SignInState, 'idle' | 'connecting'> | 'outdated'
])[] = [
  [/program is too old/i, 'outdated'],
  [/verification required/i, 'verify'],
  [/not available in this country/i, 'country'],
  [/can't use Antigravity|eligible Antigravity subscription/i, 'ineligible'],
  [/did not keep the sign-in/i, 'notApart']
]

export function signInOutcome(
  error: unknown
): Exclude<SignInState, 'idle' | 'connecting'> | 'notInstalled' | 'outdated' {
  const message = error instanceof Error ? error.message : String(error)
  const google = GOOGLE_SAYS.find(([pattern]) => pattern.test(message))?.[1]
  if (google) {
    return google
  }
  // Refusing on the company's page is a change of mind too.
  if (/cancell?ed|denied/i.test(message)) {
    return 'cancelled'
  }
  if (/took too long/i.test(message)) {
    return 'timedOut'
  }
  if (/did not accept that code/i.test(message)) {
    return 'codeRefused'
  }
  if (/did not say whose|could not resolve the account/i.test(message)) {
    return 'unidentified'
  }
  return /cli not found|ENOENT/i.test(message) ? 'notInstalled' : 'failed'
}
