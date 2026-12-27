/** Where the pages keep their cookies and logins: apart from the app and from the person's browser. */
export const WEB_PARTITION = 'persist:poe2-web'

export const WEB_CHANNELS = {
  /** Window to main: the person's answer to one question, by its id. */
  answer: 'poe2-web:answer',
  /** Window to main: erase every login and all that sites kept. Takes nothing; true once it is gone. */
  forgetSites: 'poe2-web:forget-sites',
  /** Window to main: the person pressed a button of the app that moves this page. */
  pressed: 'poe2-web:pressed',
  /** Main to window: what a page asked for or what happened to a file. */
  event: 'poe2-web:event'
} as const

export const WEB_ANSWERS = ['yes', 'no', 'cancel', 'show'] as const
export type WebAnswer = (typeof WEB_ANSWERS)[number]

/** `page` is the number Electron gives the page; the window matches it to its own tab. */
export type WebEvent =
  | { kind: 'wants-page'; page: number; url: string }
  | { kind: 'wants-copy'; page: number; id: string; site: string }
  | { kind: 'wants-file'; page: number; id: string; site: string; name: string; program: boolean }
  /** `part` goes from 0 to 1; null when the site did not say the size. */
  | { kind: 'file-moved'; id: string; part: number | null }
  | { kind: 'file-ended'; id: string; saved: boolean }
  /** The question no longer stands: the page left or closed. */
  | { kind: 'withdrawn'; id: string }
  /** The site answered with an error of its own, such as 403. `person` when what it wants is to be
   *  sure that a person is there. */
  | { kind: 'site-refused'; page: number; status: number; person: boolean }
  /** The person pressed something in the page. */
  | { kind: 'pressed'; page: number }
  /** The page tried to lead to this computer, the home network or a program. */
  | { kind: 'way-refused'; page: number }
  /** The page was going to the official trade site, which opened in the person's own browser. */
  | { kind: 'trade-outside'; page: number }
  /** The page about to fail has a name the internet does not know. */
  | { kind: 'way-lost'; page: number }
  /** A key of the app pressed while the page had the keyboard. */
  | { kind: 'key'; key: string; ctrl: boolean; alt: boolean }

export type Poe2WebApi = {
  answer: (id: string, answer: WebAnswer) => Promise<void>
  forgetSites: () => Promise<boolean>
  pressed: (page: number) => Promise<void>
  onEvent: (callback: (event: WebEvent) => void) => () => void
}

/** For a channel that takes no field: the window cannot say what to erase. */
export function readNothing(args: readonly unknown[]): [] {
  if (args.length > 0) {
    throw new Error('Blocked by Path of Newbie IPC policy: this channel takes nothing')
  }
  return []
}

/** The only field of the channel that tells of a press: the number Electron gives the page. */
export function readPressedPage(args: readonly unknown[]): [number] {
  const [page] = args
  if (args.length !== 1 || !Number.isSafeInteger(page) || (page as number) < 1) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid page')
  }
  return [page as number]
}

/** The only fields the answer channel takes. */
export function readWebAnswer(args: readonly unknown[]): [string, WebAnswer] {
  const [id, answer] = args
  if (
    args.length !== 2 ||
    typeof id !== 'string' ||
    !/^[0-9a-f-]{36}$/.test(id) ||
    !WEB_ANSWERS.includes(answer as WebAnswer)
  ) {
    throw new Error('Blocked by Path of Newbie IPC policy: invalid answer to a page')
  }
  return [id, answer as WebAnswer]
}
