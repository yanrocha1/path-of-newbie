import type { Poe2TreeVersion } from '../build/build-types'
import type { CopiedItemCard } from '../copied-item'
import { OWN_SLOTS, type OwnSlot } from '../live'
import type { AdjustChoice } from '../trade/adjust-lines'
import type { Poe2CompactTree } from '../tree'
import type { PicturesDoor } from '../game-pictures'
import { isAgentFace, type AgentFaceId } from '../player'
import {
  readBirth,
  readDraft,
  readId,
  readOrigin,
  readPlace,
  type AskedQuestion,
  type Birth,
  type QuestionOrigin,
  type QuestionPlace,
  type ShownQuestion
} from './question'
import { fields, oneOf, words, wordsOrNull } from './fields'
import type { PanelView } from './panel'
import { readPanelReport, type PanelReport } from './panel-report'
import { readPlaying, type PlayingView } from './playing'
import { readPlayingAct, type PlayingAct } from './playing-acts'
import { readChoice, type WholeView } from './whole'
import { AI_PROBLEMS, readOpacity, type AiProblem } from './windows-state'

export type GlanceChat = {
  /** `none`: a new conversation waits for its first message. `ended`: only to be read again. */
  status: 'none' | 'ended' | 'idle' | 'answering' | 'needs-you'
  /** Which conversation it is, so that a question goes to the one that was read. */
  id: string | null
  /** The name it has in the app; null in a new one. */
  title: string | null
  question: string | null
  answer: string | null
  /** Why the last question has no whole answer. */
  problem: AiProblem | null
}

/** Everything the two small windows know: they never see the conversation itself or the files. */
export type GlanceSnapshot = {
  language: 'pt' | 'en'
  agent: { name: string; face: AgentFaceId }
  /** The panel to play beside; null with no build. */
  playing: PlayingView | null
  chat: GlanceChat
  nextStep: string | null
  /** The build's file was saved: the new one is on the screen, or only the person can choose. */
  build: 'updated' | 'choose' | null
  /** Only while the panel over the game is open. */
  panel?: PanelReport | null
}

export const ANSWER_LIMIT = 12_000
const NAME_LIMIT = 80
const CHAT_STATUSES = ['none', 'ended', 'idle', 'answering', 'needs-you'] as const
/** A longer step stays in the answer, where it is read whole. */
export const STEP_LIMIT = 300

/** Rebuilds what the app sends field by field, so nothing else can reach the small windows. */
export function readGlanceSnapshot(raw: unknown): GlanceSnapshot {
  const from = fields(raw, 'snapshot')
  const agent = fields(from.agent, 'agent')
  const chat = fields(from.chat, 'conversation')
  return {
    language: from.language === 'en' ? 'en' : 'pt',
    agent: {
      name: words(agent.name, NAME_LIMIT),
      face: isAgentFace(agent.face) ? agent.face : 'newbie'
    },
    playing: readPlaying(from.playing),
    chat: {
      status: oneOf(CHAT_STATUSES, chat.status) ?? 'none',
      id: chat.id === null || chat.id === undefined ? null : readId(chat.id),
      title: wordsOrNull(chat.title, NAME_LIMIT),
      question: wordsOrNull(chat.question, STEP_LIMIT),
      answer: wordsOrNull(chat.answer, ANSWER_LIMIT),
      problem: oneOf(AI_PROBLEMS, chat.problem)
    },
    nextStep: wordsOrNull(from.nextStep, STEP_LIMIT),
    build: oneOf(['updated', 'choose'], from.build),
    ...(from.panel !== undefined && { panel: readPanelReport(from.panel) })
  }
}

/** What the app sends: what the windows show, and what main alone needs to keep a question from
 *  going to a conversation it was not written for. */
export type WindowsReport = {
  shown: GlanceSnapshot
  /** The conversation in `shown`, with its AI and account. */
  place: QuestionPlace | null
  /** The conversation the kept question came from, for as long as there is one. */
  origin: QuestionOrigin | null
  /** The last conversation begun, so that what was typed before it existed goes to it. */
  birth: Birth | null
  /** How many times somebody signed in to that AI since the app opened; null while it needs it. */
  signIns: number | null
}

export function readWindowsReport(raw: unknown): WindowsReport {
  const from = fields(raw, 'report')
  const shown = readGlanceSnapshot(from.shown)
  const place = readPlace(from.place)
  return {
    shown,
    place: place?.chat === shown.chat.id ? place : null,
    origin: readOrigin(from.origin),
    birth: readBirth(from.birth),
    signIns: Number.isInteger(from.signIns) ? Number(from.signIns) : null
  }
}

/** What each window is told. */
export type GlanceView = {
  /** Null until the app has said something. */
  snapshot: GlanceSnapshot | null
  /** The app's, also before it has said anything else. */
  language: 'pt' | 'en'
  opacity: number
  clicksPass: boolean
  /** Set so in the app: showing the window again does not bring the mouse back to it. */
  alwaysPass: boolean
  shortcut: string
  /** The shortcut belongs to another program: only the app brings this window back. */
  shortcutTaken: boolean
  question: ShownQuestion
  /** The item the person copied last in the game. */
  copied: CopiedItemCard | null
  /** The same one after its card was closed. `playing.copied` says whether it still stands. */
  lastCopied: CopiedItemCard | null
  /** Only over the game: where the card is in the window, while the panel shares it. */
  cardAt?: { x: number; y: number; width: number; height: number } | null
  /** Only over the game, while the person has it open. */
  panel?: PanelView | null
  /** Only of the whole search over the game. */
  whole?: WholeView | null
  /** The second screen shows the conversation beside the panel. */
  secondChat: boolean
}

/** Ask or search happen in the app: this window only says which button was pressed. */
export type CopiedItemAct =
  | { name: 'item-dismiss' | 'item-ask' | 'item-search'; id: string }
  /** The person wears it there. */
  | { name: 'item-wear'; id: string; slot: OwnSlot }

export type GlanceAct =
  | { name: 'hide' }
  | { name: 'open-app' }
  /** The keyboard goes back to the window behind, as when it is clicked. */
  | { name: 'leave' }
  | { name: 'let-clicks-pass' }
  | { name: 'opacity'; value: number }
  /** What is typed and not sent, kept while the window is closed. */
  | { name: 'draft'; id: string; text: string }
  /** For a question that may have arrived: it did, or it is to be asked once more. */
  | { name: 'arrived' | 'ask-again'; id: string }
  /** Shows, in the app, the conversation this question was written in. */
  | { name: 'open-origin'; id: string }
  | { name: 'second-chat'; value: boolean }
  /** The person's press, with the lines they left marked. */
  | { name: 'whole-search'; id: string; choice: readonly AdjustChoice[] }
  /** The person pushed the column to there, from the left of its window. */
  | { name: 'whole-push'; x: number }
  | CopiedItemAct
  | PlayingAct

/** Rebuilds the request; there is nothing here that could reach another program. */
export function readGlanceAct(raw: unknown): GlanceAct {
  const { name, value, id, text, slot, choice, x } = fields(raw, 'request')
  const onPanel = readPlayingAct(raw)
  if (onPanel) {
    return onPanel
  }
  if (name === 'second-chat' && typeof value === 'boolean') {
    return { name, value }
  }
  const plain = oneOf(['hide', 'open-app', 'leave', 'let-clicks-pass'], name)
  if (plain) {
    return { name: plain }
  }
  if (name === 'draft') {
    return { name, id: readId(id), text: readDraft(text) }
  }
  const place = name === 'item-wear' ? oneOf(OWN_SLOTS, slot) : null
  if (place) {
    return { name: 'item-wear', id: readId(id), slot: place }
  }
  const onItem = oneOf(['item-dismiss', 'item-ask', 'item-search'], name)
  if (onItem) {
    return { name: onItem, id: readId(id) }
  }
  const chosen = name === 'whole-search' ? readChoice(choice) : null
  if (chosen) {
    return { name: 'whole-search', id: readId(id), choice: chosen }
  }
  if (name === 'whole-push' && typeof x === 'number' && Number.isFinite(x)) {
    return { name, x }
  }
  if (name === 'arrived' || name === 'ask-again' || name === 'open-origin') {
    return { name, id: readId(id) }
  }
  const opacity = name === 'opacity' ? readOpacity(value) : null
  if (opacity !== null) {
    return { name: 'opacity', value: opacity }
  }
  throw new Error('Blocked by Path of Newbie: unknown request')
}

/** `window.poe2Glance`: all that a small window can do. */
export type Poe2GlanceApi = {
  look: () => Promise<GlanceView>
  /** What became of it comes in the view's `question`, also to a window opened later. */
  ask: (question: AskedQuestion) => Promise<void>
  act: (act: GlanceAct) => Promise<void>
  /** The game's points for one version, to draw them; null when the app does not have it. */
  tree: (version: Poe2TreeVersion) => Promise<Poe2CompactTree | null>
  pictures: PicturesDoor
  onLooked: (callback: (view: GlanceView) => void) => () => void
}
