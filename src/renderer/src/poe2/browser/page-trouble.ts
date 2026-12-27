import type { TextKey } from '../i18n/use-text'

export type PageTrouble =
  | 'offline'
  | 'notFound'
  | 'noAnswer'
  | 'wayDown'
  | 'unsafe'
  | 'internal'
  | 'crashed'
  | 'other'

const ABORTED = -3
const BLOCKED_BY_APP = -20
const NOT_FOUND = new Set([-105, -137])
// Our own way out answers with it: the site did not answer, or its name leads nowhere.
const WAY_CLOSED = -120
const NO_ANSWER = new Set([-7, -100, -101, -102, -104, -109, -111, -118, WAY_CLOSED, -324])
/** Our way out is down, not the site. Trying again opens it. */
const WAY_DOWN = -130
const NO_NETWORK = new Set([-21, -106])

/** What Chromium's error number means to a person. Null: the page was only stopped or replaced. */
export function troubleOf(code: number, online: boolean, lostName = false): PageTrouble | null {
  if (code === ABORTED) {
    return null
  }
  if (code === BLOCKED_BY_APP) {
    return 'internal'
  }
  if (!online || NO_NETWORK.has(code)) {
    return 'offline'
  }
  if (code === WAY_DOWN) {
    return 'wayDown'
  }
  if (NOT_FOUND.has(code) || (lostName && code === WAY_CLOSED)) {
    return 'notFound'
  }
  if (NO_ANSWER.has(code)) {
    return 'noAnswer'
  }
  // The whole 200 range is about certificates.
  return code <= -200 && code > -300 ? 'unsafe' : 'other'
}

/** Why an address did not open here. */
export const REFUSED_WORDS = {
  unreadable: 'webRefused',
  internal: 'webInternal',
  trade: 'webTrade'
} as const satisfies Record<string, TextKey>

export const TROUBLE_WORDS: Record<PageTrouble, { title: TextKey; text: TextKey }> = {
  offline: { title: 'offlineTitle', text: 'pageOfflineText' },
  notFound: { title: 'pageNotFound', text: 'pageNotFoundText' },
  noAnswer: { title: 'pageNoAnswer', text: 'pageNoAnswerText' },
  wayDown: { title: 'pageWayDown', text: 'pageWayDownText' },
  unsafe: { title: 'pageUnsafe', text: 'pageUnsafeText' },
  internal: { title: 'pageInternal', text: 'pageInternalText' },
  crashed: { title: 'pageCrashed', text: 'pageCrashedText' },
  other: { title: 'pageOther', text: 'pageOtherText' }
}
