import type { WindowsReport } from './glance'
import type { SentQuestion } from './question'
import type { PlayingAct } from './playing-acts'
import { readOpacity, type PanelSettings } from './panel'
import { readShortcut } from './shortcut'
import { COPY_OPENS, type CopyOpens, type WholeSettings } from './whole'

/** Between the app's own window and the ones it opens: the second screen and those over the game. */
export const POE2_WINDOWS_CHANNELS = {
  // The app's window asks.
  get: 'poe2Windows:get',
  change: 'poe2Windows:change',
  publish: 'poe2Windows:publish',
  answerQuestion: 'poe2Windows:answerQuestion',
  // It is told.
  changed: 'poe2Windows:changed',
  asked: 'poe2Windows:asked',
  // Which of its own conversations to show: the one a kept question was written in. It carries only
  // that number, and the app opens nothing that is not in its list.
  openChat: 'poe2Windows:openChat',
  // What was pressed on the panel to play beside, in one of the two windows.
  playing: 'poe2Windows:playing',
  // The small windows ask.
  look: 'poe2Glance:look',
  ask: 'poe2Glance:ask',
  act: 'poe2Glance:act',
  tree: 'poe2Glance:tree',
  // They are told.
  looked: 'poe2Glance:looked'
} as const

/** The only ones main answers; src/main/poe2/windows checks who asks and every field. */
export const POE2_WINDOWS_HANDLED: readonly string[] = [
  // The app's window alone: how the two are, changing that, what they show, and what became of a
  // question typed in one.
  POE2_WINDOWS_CHANNELS.get,
  POE2_WINDOWS_CHANNELS.change,
  POE2_WINDOWS_CHANNELS.publish,
  POE2_WINDOWS_CHANNELS.answerQuestion,
  // The two small windows alone: read what to show, ask in the same conversation, and hide, fade
  // or leave themselves. None of them reaches another program.
  POE2_WINDOWS_CHANNELS.look,
  POE2_WINDOWS_CHANNELS.ask,
  POE2_WINDOWS_CHANNELS.act,
  // The game's own points, to draw the tree: only for the second screen, and it takes only one of
  // the known versions.
  POE2_WINDOWS_CHANNELS.tree
]

/** Where the answer to a copied item shows over the game. */
export const OVER_PLACES = ['item', 'corner'] as const
export type OverPlace = (typeof OVER_PLACES)[number]
export type OverSettings = {
  /** By itself, for some seconds. */
  on: boolean
  place: OverPlace
}
export const DEFAULT_OVER: OverSettings = { on: true, place: 'item' }

export type Poe2WindowsState = {
  over: OverSettings
  /** The game is in exclusive full screen, where the answer does not show over it. */
  overHidden: boolean
  panel: PanelSettings
  panelShown: boolean
  /** Another program already has its shortcut. */
  panelKeyTaken: boolean
  whole: WholeSettings
  /** The same, of the whole search. */
  wholeKeyOf: 'panel' | 'other' | null
  secondOpen: boolean
  /** The second screen keeps words that were not sent. */
  unsent: boolean
  /** The conversation they were written in, when that is known. */
  unsentFrom: string | null
}

export type Poe2WindowsChange =
  | { name: 'second'; value: boolean }
  /** While the person presses the new keys, the old ones must not act. */
  | { name: 'choosingShortcut'; value: boolean }
  /** The answer to a copied item, over the game by itself. */
  | { name: 'over'; value: boolean }
  | { name: 'overPlace'; value: OverPlace }
  | { name: 'panel'; value: boolean }
  | { name: 'panelShortcut'; value: string }
  | { name: 'panelOpacity'; value: number }
  /** Back to its first place and size. */
  | { name: 'panelPlace'; value: true }
  /** What a copy in the game opens. */
  | { name: 'copyOpens'; value: CopyOpens }
  | { name: 'wholeShortcut'; value: string }
  /** The person has read that the game hides the answer. */
  | { name: 'overHidden'; value: false }
  /** The app's, for the window that shows without the app having told it anything else. */
  | { name: 'language'; value: 'pt' | 'en' }

const SWITCHES = [
  'second',
  'choosingShortcut',
  'over',
  'panel'
] as const

const refused = (what: string): Error => new Error(`Blocked by Path of Newbie: ${what}`)

/** Rebuilds the request field by field; anything else in it is refused or left behind. */
export function readWindowsChange(raw: unknown): Poe2WindowsChange {
  const { name, value } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const known = SWITCHES.find((entry) => entry === name)
  if (known && typeof value === 'boolean') {
    return { name: known, value }
  }
  if (name === 'panelPlace' && value === true) {
    return { name, value }
  }
  if (name === 'overHidden' && value === false) {
    return { name, value }
  }
  if (
    (name === 'panelShortcut' || name === 'wholeShortcut') &&
    typeof value === 'string'
  ) {
    const read = readShortcut(value)
    if (read.ok) {
      return { name, value: read.accelerator }
    }
  }
  if (name === 'panelOpacity') {
    const opacity = readOpacity(value)
    if (opacity !== null) {
      return { name, value: opacity }
    }
  }
  const place = name === 'overPlace' ? OVER_PLACES.find((one) => one === value) : undefined
  if (place) {
    return { name: 'overPlace', value: place }
  }
  const opens = name === 'copyOpens' ? COPY_OPENS.find((one) => one === value) : undefined
  if (opens) {
    return { name: 'copyOpens', value: opens }
  }
  if (name === 'language' && (value === 'pt' || value === 'en')) {
    return { name, value }
  }
  throw refused('unknown window change')
}

/** On until the person turns it off. */
export function readOverSettings(raw: unknown): OverSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  return {
    on: saved.on !== false,
    place: OVER_PLACES.find((one) => one === saved.place) ?? DEFAULT_OVER.place
  }
}

/** Why the AI did not answer, as the small window can say it in one line. */
export const AI_PROBLEMS = [
  'ai-limit',
  'ai-sign-in',
  'ai-offline',
  'ai-not-opened',
  'ai-stopped',
  /** Only a new conversation can take it: this one's history is in another account, for one. */
  'ai-over',
  'ai-failed'
] as const
export type AiProblem = (typeof AI_PROBLEMS)[number]

/** What became of a question typed in the mini window. */
export const QUESTION_OUTCOMES = [
  'sent',
  /** There is none to ask in: a new one waits for its first message, or this one ended. */
  'no-chat',
  /** The app shows another conversation than the one the question was typed under. */
  'other-chat',
  'busy',
  'failed',
  /** It may have arrived, so it is never sent again by itself. */
  'unsure',
  ...AI_PROBLEMS
] as const
export type QuestionOutcome = (typeof QUESTION_OUTCOMES)[number]
/** `waiting`: the app has it, and the AI has not answered yet. */
export type QuestionNews = QuestionOutcome | 'waiting'

/** `window.api.poe2Windows`, for the app's own window. */
export type Poe2WindowsApi = {
  get: () => Promise<Poe2WindowsState>
  change: (change: Poe2WindowsChange) => Promise<Poe2WindowsState>
  /** What the small windows show from now on. */
  publish: (report: WindowsReport) => Promise<void>
  answerQuestion: (id: string, news: QuestionNews) => Promise<void>
  onChanged: (callback: (state: Poe2WindowsState) => void) => () => void
  onAsked: (callback: (question: SentQuestion) => void) => () => void
  /** The person asked, in the small window, to see this conversation again. */
  onOpenChat: (callback: (id: string) => void) => () => void
  /** The person pressed something on the panel in another window. */
  onPlaying: (callback: (act: PlayingAct) => void) => () => void
}
