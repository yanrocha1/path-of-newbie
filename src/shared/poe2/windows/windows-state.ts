import type { WindowsReport } from './glance'
import type { SentQuestion } from './question'
import type { PlayingAct } from './playing-acts'
import { readCorner, type PanelCorner, type PanelSettings } from './panel'
import { DEFAULT_MINI_SHORTCUT, readShortcut } from './shortcut'
import { COPY_OPENS, type CopyOpens, type WholeSettings } from './whole'

/** Between the app's own window and the two small ones it opens: the second screen and the mini
 *  window that stays over the game. */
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

/** Below this it can no longer be read, nor found again. */
export const LEAST_OPACITY = 40

export type MiniSettings = {
  /** Off: no shortcut is taken and no window exists. */
  on: boolean
  shortcut: string
  /** In percent. */
  opacity: number
  /** Whether it opens already letting the mouse through to what is behind it. */
  clicksPass: boolean
}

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
  mini: MiniSettings
  over: OverSettings
  /** The game is in exclusive full screen, where the answer does not show over it. */
  overHidden: boolean
  panel: PanelSettings
  panelShown: boolean
  /** Who has the panel's shortcut, when it is not the panel. */
  panelKeyOf: 'mini' | 'other' | null
  whole: WholeSettings
  /** The same, of the whole search. */
  wholeKeyOf: 'mini' | 'panel' | 'other' | null
  miniShown: boolean
  secondOpen: boolean
  /** Another program already has the shortcut. */
  shortcutTaken: boolean
  /** The small window keeps words that were not sent. */
  unsent: boolean
  /** The conversation they were written in, when that is known. */
  unsentFrom: string | null
}

export const DEFAULT_MINI: MiniSettings = {
  on: false,
  shortcut: DEFAULT_MINI_SHORTCUT,
  opacity: 90,
  clicksPass: false
}

export type Poe2WindowsChange =
  | { name: 'mini'; value: boolean }
  | { name: 'miniShown'; value: boolean }
  | { name: 'second'; value: boolean }
  | { name: 'clicksPass'; value: boolean }
  /** The small window goes back to its first place and size. */
  | { name: 'miniPlace'; value: true }
  /** While the person presses the new keys, the old ones must not act. */
  | { name: 'choosingShortcut'; value: boolean }
  | { name: 'shortcut'; value: string }
  | { name: 'opacity'; value: number }
  /** The answer to a copied item, over the game by itself. */
  | { name: 'over'; value: boolean }
  | { name: 'overPlace'; value: OverPlace }
  | { name: 'panel'; value: boolean }
  | { name: 'panelShortcut'; value: string }
  | { name: 'panelCorner'; value: PanelCorner }
  /** What a copy in the game opens. */
  | { name: 'copyOpens'; value: CopyOpens }
  | { name: 'wholeShortcut'; value: string }
  /** The person has read that the game hides the answer. */
  | { name: 'overHidden'; value: false }
  /** The app's, for the window that shows without the app having told it anything else. */
  | { name: 'language'; value: 'pt' | 'en' }

const SWITCHES = [
  'mini',
  'miniShown',
  'second',
  'clicksPass',
  'choosingShortcut',
  'over',
  'panel'
] as const

export function readOpacity(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(100, Math.max(LEAST_OPACITY, Math.round(value)))
    : null
}

const refused = (what: string): Error => new Error(`Blocked by Path of Newbie: ${what}`)

/** Rebuilds the request field by field; anything else in it is refused or left behind. */
export function readWindowsChange(raw: unknown): Poe2WindowsChange {
  const { name, value } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const known = SWITCHES.find((entry) => entry === name)
  if (known && typeof value === 'boolean') {
    return { name: known, value }
  }
  if (name === 'miniPlace' && value === true) {
    return { name, value }
  }
  if (name === 'overHidden' && value === false) {
    return { name, value }
  }
  if (
    (name === 'shortcut' || name === 'panelShortcut' || name === 'wholeShortcut') &&
    typeof value === 'string'
  ) {
    const read = readShortcut(value)
    if (read.ok) {
      return { name, value: read.accelerator }
    }
  }
  if (name === 'opacity') {
    const opacity = readOpacity(value)
    if (opacity !== null) {
      return { name, value: opacity }
    }
  }
  const place = name === 'overPlace' ? OVER_PLACES.find((one) => one === value) : undefined
  if (place) {
    return { name: 'overPlace', value: place }
  }
  const corner = name === 'panelCorner' ? readCorner(value) : undefined
  if (corner) {
    return { name: 'panelCorner', value: corner }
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

export function readMiniSettings(raw: unknown): MiniSettings {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const shortcut = typeof saved.shortcut === 'string' ? readShortcut(saved.shortcut) : null
  return {
    on: saved.on === true,
    shortcut: shortcut?.ok ? shortcut.accelerator : DEFAULT_MINI.shortcut,
    opacity: readOpacity(saved.opacity) ?? DEFAULT_MINI.opacity,
    clicksPass: saved.clicksPass === true
  }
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
