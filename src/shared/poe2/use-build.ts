import type { Poe2BuildErrorCode } from './build/build-errors'

// poe2: a build the AI puts in use from inside a conversation, by the person's click or, with full
// access, at once when they ask.

export const POE2_USE_BUILD_CHANNELS = {
  get: 'poe2-use-build:get',
  use: 'poe2-use-build:use',
  goBack: 'poe2-use-build:go-back',
  moves: 'poe2-use-build:moves',
  moved: 'poe2-use-build:moved',
  /** Main to window: a card changed, or a conversation has another build now. */
  changed: 'poe2-use-build:changed'
} as const

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export const isUseId = (value: unknown): value is string =>
  typeof value === 'string' && ID.test(value)

export type BuildToUse = {
  readonly id: string
  /** `replaced`: another build came to the screens after it, by some other way. */
  readonly state: 'waiting' | 'used' | 'replaced' | 'undone'
  readonly name: string
  /** The ascendancy, or the class before it. */
  readonly character: string
  /** Null when the file does not say it. */
  readonly level: number | null
  /** How many stages it has; one when it has no others. */
  readonly stages: number
  /** The build it takes, or took, the place of. */
  readonly before: string | null
  /** The same class and ascendancy: marks, pieces and character go along. */
  readonly isNewer: boolean
}

export type UseBuildDone =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'gone' | Poe2BuildErrorCode }

/** A conversation that has to be given to a kept build. */
export type ChatMove = {
  readonly id: string
  readonly sessionId: string
  readonly build: string
}

export type Poe2UseBuildApi = {
  /** Null for a card of before the app was closed that nobody used. */
  get: (id: string) => Promise<BuildToUse | null>
  use: (id: string) => Promise<UseBuildDone>
  goBack: (id: string) => Promise<UseBuildDone>
  /** Those the window did not say it did yet, also from before the app was closed. */
  moves: () => Promise<readonly ChatMove[]>
  moved: (id: string) => Promise<void>
  onChanged: (callback: () => void) => () => void
}

export const USE_MARK = '[build to use]'
/** `isDone`: it was put in use at once, and the conversation shows one line of it, not the card. */
export const toUseReceipt = (id: string, isDone = false): string =>
  `${USE_MARK} ${id}${isDone ? ' done' : ''}`

/** Whether the receipt of this one says it was done at once. */
export const isDoneIn = (output: string, id: string): boolean => output.includes(`] ${id} done`)

/** Only an id in the shape the app gives, on the first line of the tool's answer. */
export function toUseIn(output: string): string | null {
  const id = /\[build to use\] ([0-9a-f-]{36})(?![0-9a-f-])/.exec(output)?.[1]
  return isUseId(id) ? id : null
}
