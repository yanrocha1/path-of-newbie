import { companionChoices, type CompanionChoices } from '../../../../shared/poe2/companion-choices'
import {
  isAgentFace,
  playerProfile,
  type AgentFaceId,
  type PlayerProfile
} from '../../../../shared/poe2/player'
import {
  savedAsks,
  savedMarks,
  savedNotebook,
  type KeptNotebook
} from '../../../../shared/poe2/notebook'
import type { GameLanguage } from '../../../../shared/poe2/game-language'
import { AIS, DEFAULT_AI_ID, type AiId } from '../ai/ai-registry'
import { isArtChoice, type ArtChoice } from '../art/class-art'
import { NO_CHAT_BUILDS, savedChatBuilds, type ChatBuilds } from '../chat/chat-builds'
import { savedAiOptions, savedTexts } from './saved-texts'

export type Poe2Language = CompanionChoices['language']
export type CharacterSource = CompanionChoices['character']
export const TEXT_SIZES = ['smaller', 'normal', 'large', 'larger'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export type LevelingView = 'road' | 'list'
/** The model and effort picked for one AI, as Orca's launch options name them. */
export type AiOptions = Readonly<Record<string, string>>

export type Poe2Preferences = PlayerProfile &
  KeptNotebook & {
    setupDone: boolean
    /** Was shown what helps while playing and what is off of it, so that never comes by itself again. */
    readyToPlaySeen: boolean
    /** The first run began when it already asked for a name; false for who began before that. */
    asksName: boolean
    language: Poe2Language
    /** Names of the game; apart from the app's own words. */
    gameLanguage: GameLanguage
    /** What the game says of them: in the app's language, or as in the game. */
    gameTexts: GameTextsChoice
    spoilers: boolean
    /** How the Leveling tab shows the plan. */
    levelingView: LevelingView
    /** The Playing tab tells how the last map of the endgame went. */
    lastMap: boolean
    ai: AiId
    /** They left the choice of an AI for later: `ai` is only the one a later choice starts from. */
    aiLater: boolean
    character: CharacterSource
    /** The imported build's key. */
    build: string
    forgets: number
    /** The window's storage was written anew since the last "forget me", so its files lost the words. */
    storageRenewed: boolean
    /** The drawing behind the screens. */
    art: ArtChoice
    textSize: TextSize
    /** The app's light animations. */
    motion: boolean
    aiOptions: Readonly<Partial<Record<AiId, AiOptions>>>
    /** The conversation's width in px; null follows the window. */
    chatWidth: number | null
    /** Only the conversation shows. */
    /** The column of the conversation, in a wide window. */
    chatOpen: boolean
    panelHidden: boolean
    /** The choices each conversation began with, by its id, or that it last heard spoilers. */
    chats: Readonly<Record<string, string>>
    /** Whose character each conversation was about, for the list. */
    chatCharacters: Readonly<Record<string, string>>
    /** The face that answers in each conversation. */
    chatFaces: Readonly<Record<string, AgentFaceId>>
    /** The conversation each new one went on from: the AI gets a summary of it. */
    chatFollows: Readonly<Record<string, string>>
    /** Which conversation is each build's. */
    chatBuilds: ChatBuilds
    /** The list of conversations beside the current one; null follows the window. */
    chatListOpen: boolean | null
    /** The phrases they always use. */
    asks: readonly string[]
    /** Marks of the requests that repeat and the person does not want kept. */
    asksRefused: readonly string[]
    /** The conversations the app opened to learn from the others, until they are erased. */
    learnChats: readonly string[]
    /** The AI's next message is suggested in the empty field; Orca's own setting follows it. */
    suggestsNext: boolean
    /** Marks of the suggestions the person took, for the notebook. */
    suggested: readonly string[]
  }

export type GameTextsChoice = 'app' | 'game'

export const DEFAULTS: Poe2Preferences = {
  ...playerProfile(null),
  setupDone: false,
  readyToPlaySeen: false,
  asksName: true,
  language: 'pt',
  gameLanguage: 'en',
  gameTexts: 'app',
  spoilers: false,
  levelingView: 'road',
  lastMap: true,
  ai: DEFAULT_AI_ID,
  aiLater: false,
  character: 'none',
  build: '',
  forgets: 0,
  storageRenewed: false,
  art: 'class',
  textSize: 'normal',
  motion: true,
  aiOptions: {},
  chatWidth: null,
  chatOpen: false,
  panelHidden: false,
  chats: {},
  chatCharacters: {},
  chatFaces: {},
  chatFollows: {},
  chatBuilds: NO_CHAT_BUILDS,
  chatListOpen: null,
  notes: null,
  noteAbout: {},
  erased: [],
  learns: true,
  asks: [],
  asksRefused: [],
  learnChats: [],
  suggestsNext: true,
  suggested: []
}

/** The defaults, with what was not a choice of the look and the ways: the build, the conversations,
 *  the languages and how far the first run went. */
export function asOnFirstDay(now: Poe2Preferences): Poe2Preferences {
  const { setupDone, readyToPlaySeen, language, gameLanguage, gameTexts, ai, aiLater } = now
  const { character, build, forgets, chats, chatCharacters, chatFaces, chatFollows } = now
  const { chatBuilds, learnChats } = now
  return {
    ...DEFAULTS,
    setupDone,
    readyToPlaySeen,
    language,
    gameLanguage,
    gameTexts,
    ai,
    aiLater,
    character,
    build,
    forgets,
    chats,
    chatCharacters,
    chatFaces,
    chatFollows,
    chatBuilds,
    learnChats
  }
}

export function parsePreferences(raw: string | null): Poe2Preferences {
  let saved: Partial<Record<keyof Poe2Preferences | 'buildId', unknown>> = {}
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed === 'object') {
      saved = parsed
    }
  } catch {
    // Unreadable choices restart the first-run steps.
  }
  const choices = companionChoices(saved)
  return {
    setupDone: saved.setupDone === true,
    readyToPlaySeen: saved.readyToPlaySeen === true,
    // Every saved copy says how far the first run went; without that, there was none.
    asksName: saved.asksName === true || saved.setupDone === undefined,
    ...choices,
    ...playerProfile(saved),
    ...(choices.character === 'build' && typeof saved.buildId === 'string'
      ? { build: saved.buildId }
      : {}),
    gameTexts: saved.gameTexts === 'game' ? 'game' : DEFAULTS.gameTexts,
    storageRenewed: saved.storageRenewed === true,
    ai: AIS.find(({ id }) => id === saved.ai)?.id ?? DEFAULTS.ai,
    aiLater: saved.aiLater === true,
    levelingView: saved.levelingView === 'list' ? 'list' : DEFAULTS.levelingView,
    lastMap: saved.lastMap !== false,
    art: isArtChoice(saved.art) ? saved.art : DEFAULTS.art,
    textSize: TEXT_SIZES.find((size) => size === saved.textSize) ?? DEFAULTS.textSize,
    motion: saved.motion !== false,
    aiOptions: savedAiOptions(saved.aiOptions),
    chatWidth: typeof saved.chatWidth === 'number' && saved.chatWidth > 0 ? saved.chatWidth : null,
    chatOpen: saved.chatOpen === true,
    panelHidden: saved.panelHidden === true,
    chats: savedTexts(saved.chats),
    chatCharacters: savedTexts(saved.chatCharacters),
    chatFaces: Object.fromEntries(
      Object.entries(savedTexts(saved.chatFaces)).filter((entry): entry is [string, AgentFaceId] =>
        isAgentFace(entry[1])
      )
    ),
    chatFollows: savedTexts(saved.chatFollows),
    chatBuilds: savedChatBuilds(saved.chatBuilds),
    chatListOpen: typeof saved.chatListOpen === 'boolean' ? saved.chatListOpen : null,
    ...savedNotebook(saved),
    asks: savedAsks(saved),
    asksRefused: savedMarks(saved, 'asksRefused'),
    learnChats: savedMarks(saved, 'learnChats'),
    suggestsNext: saved.suggestsNext !== false,
    suggested: savedMarks(saved, 'suggested')
  }
}
