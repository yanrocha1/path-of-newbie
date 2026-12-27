import { create } from 'zustand'
import {
  COMPANION_BUILD_FILE,
  COMPANION_PREFERENCES_FILE,
  savedChoicesFile
} from '../../../../shared/poe2/companion-choices'
import { keptFrom, notesOf, savedAsks, withMarks, withRoom } from '../../../../shared/poe2/notebook'
import type { AgentFaceId } from '../../../../shared/poe2/player'
import { summaryKey, withGameNames } from '../../../../shared/poe2/build/build-summary'
import { withGemOrder } from '../../../../shared/poe2/build/summary-gem-order'
import type { AiId } from '../ai/ai-registry'
import { withChatBuilds, type ChatBuilds } from '../chat/chat-builds'
import { loadGameWords, wordsIn } from '../game-tip/game-texts'
import { companionPath, readChoicesFile } from './companion-path'
import { DEFAULTS, parsePreferences, type Poe2Preferences } from './saved-preferences'
import { withLatest } from './saved-texts'
import { gemsToTell } from './told-gems'
import { atlasToTell, writeAtlas, type AtlasNow } from './told-atlas'

export { parsePreferences, TEXT_SIZES } from './saved-preferences'
export type {
  AiOptions,
  CharacterSource,
  LevelingView,
  Poe2Language,
  Poe2Preferences,
  TextSize
} from './saved-preferences'

const STORAGE_KEY = 'poe2.preferences.v1'

function readSaved(): Poe2Preferences {
  try {
    return parsePreferences(localStorage.getItem(STORAGE_KEY))
  } catch {
    return DEFAULTS
  }
}

export const usePoe2Preferences = create<Poe2Preferences>(() => readSaved())

/** A "forget me" that stopped halfway. It only asks what to do: the mark may come from another PC. */
export const isForgetUnfinished = ({ forgets, storageRenewed }: Poe2Preferences): boolean =>
  forgets > 0 && !storageRenewed

/** False while the file of choices did not open: what it says is not known. */
export const arePreferencesRead = (): boolean => unread === null

let saving: Promise<void> = Promise.resolve()

let buildSummary: string | null = null

/** What the AI will be told of the imported build; written with the choices that name it. */
export function keepBuildSummary(summary: string | null): void {
  buildSummary = summary
}

/** The same, with the game's own names beside the English ones when the player's game has others. */
function toldSummary({ gameLanguage }: Poe2Preferences): string | null {
  const order = gemsToTell()
  const summary = buildSummary && order ? withGemOrder(buildSummary, order) : buildSummary
  return summary && withGameNames(summary, wordsIn(gameLanguage))
}

/** `build` names the summary beside it, which gains the calculated numbers later. `buildId` stays
 *  the same for the same build, so those numbers do not end a conversation. */
function savedChoices(
  state: Poe2Preferences,
  summary: string | null,
  atlas: AtlasNow
): Poe2Preferences & { buildId: string; atlas: string; atlasOpen: boolean } {
  const named = state.character === 'build' && summary !== null
  return {
    ...state,
    build: named ? summaryKey(summary) : state.build,
    buildId: state.build,
    atlas: atlas === null ? '' : summaryKey(atlas.told),
    atlasOpen: atlas?.isOpen === true
  }
}

/** What changed here while the file of choices was not read yet. Until it is, nothing is written over
 *  it: only that file has the profile. */
type Unread = {
  changes: Partial<Poe2Preferences>
  /** This window's own count when the reading began. */
  forgets: number
}
let unread: Unread | null = {
  changes: {},
  forgets: usePoe2Preferences.getState().forgets
}

/** What the file has comes before what was noted meanwhile. */
function withNotebook(
  file: Poe2Preferences,
  changes: Unread['changes'],
  isForgotten: boolean
): Pick<
  Poe2Preferences,
  'notes' | 'noteAbout' | 'erased' | 'asksRefused' | 'learnChats' | 'suggested'
> {
  const {
    notes = null,
    noteAbout = {},
    erased = [],
    asksRefused = [],
    learnChats = [],
    suggested = []
  } = changes
  if (isForgotten) {
    const all = [...file.learnChats, ...learnChats]
    return { notes, noteAbout, erased, asksRefused, learnChats: all, suggested }
  }
  const had = notesOf(file)
  const fresh = notesOf({ notes, noteAbout }).filter(({ id }) => had.every((one) => one.id !== id))
  return {
    ...(fresh.length === 0
      ? { notes: file.notes, noteAbout: file.noteAbout }
      : keptFrom(withRoom([...had, ...fresh]).notes)),
    erased: withMarks(file.erased, erased),
    asksRefused: withMarks(file.asksRefused, asksRefused),
    learnChats: withMarks(file.learnChats, learnChats),
    suggested: withMarks(file.suggested, suggested)
  }
}

/** The file wins, but for what the person changed here meanwhile. */
function withChanges(file: Poe2Preferences, { changes, forgets }: Unread): Poe2Preferences {
  // What was kept here before the file was read goes after what it has, unless it was all forgotten.
  const isForgotten = (changes.forgets ?? forgets) > forgets
  const { asks } = changes
  return {
    ...file,
    ...changes,
    ...withNotebook(file, changes, isForgotten),
    asks: isForgotten ? (asks ?? []) : savedAsks({ asks: [...file.asks, ...(asks ?? [])] }),
    // Each one asked here counts on top of those in the file, or an old conversation could go on.
    forgets: file.forgets + Math.max(0, (changes.forgets ?? forgets) - forgets),
    aiOptions: { ...file.aiOptions, ...changes.aiOptions },
    chats: { ...file.chats, ...changes.chats },
    chatCharacters: { ...file.chatCharacters, ...changes.chatCharacters },
    chatFaces: { ...file.chatFaces, ...changes.chatFaces },
    chatFollows: { ...file.chatFollows, ...changes.chatFollows },
    chatBuilds: changes.chatBuilds
      ? withChatBuilds(file.chatBuilds, changes.chatBuilds)
      : file.chatBuilds
  }
}

/** Takes in what the app data has. Throws, and leaves the choices unread, while it does not open. */
async function readAppData(): Promise<void> {
  const mine = (unread ??= { changes: {}, forgets: usePoe2Preferences.getState().forgets })
  const content = await readChoicesFile()
  unread = null
  if (content === null) {
    return
  }
  if (savedChoicesFile(content) !== null) {
    usePoe2Preferences.setState(withChanges(parsePreferences(content), mine))
    keepWindowCopy()
    return
  }
  // Damaged. This window's copy still knows what was forgotten; without one, assume something was:
  // the conversations until now are only read.
  if (!hasWindowCopy()) {
    const { forgets } = usePoe2Preferences.getState()
    usePoe2Preferences.setState({ forgets: Math.max(1, forgets), storageRenewed: true })
  }
  // Not waited for: it is next in the line this reading is in.
  void savePreferences().catch((error: unknown) => {
    console.error('[poe2] the damaged preferences were not replaced', error)
  })
}

const TRY_AGAIN_MS = 5000
let nextTry: ReturnType<typeof setTimeout> | undefined

/** What is on the screen and not in the file yet is saved now and then, until it is. */
function saveLater(): void {
  clearTimeout(nextTry)
  nextTry = setTimeout(() => {
    void savePreferences().catch(() => undefined)
  }, TRY_AGAIN_MS)
}

/** Writes the current choices to the app data. A launch waits for it: the AI starts from this file. */
export function savePreferences(): Promise<void> {
  const saved = saving
    .catch(() => undefined)
    .then(async () => {
      if (unread) {
        await readAppData()
      }
      await loadGameWords(usePoe2Preferences.getState().gameLanguage)
      const summary = toldSummary(usePoe2Preferences.getState())
      if (summary !== null) {
        // First, so the choices never name a summary that is not there yet.
        const filePath = await companionPath(COMPANION_BUILD_FILE)
        await window.api.fs.writeFile({ filePath, content: summary })
      }
      const atlas = atlasToTell()
      await writeAtlas(atlas?.told ?? null).catch((error: unknown) => {
        // The choices still have to be saved. The AI gets none that they do not name.
        console.error('[poe2] what the AI knows of the Atlas was not written', error)
      })
      const filePath = await companionPath(COMPANION_PREFERENCES_FILE)
      const choices = savedChoices(usePoe2Preferences.getState(), summary, atlas)
      const content = JSON.stringify(choices, null, 2)
      await window.api.fs.writeFile({ filePath, content })
    })
  saving = saved
  saved.then(
    () => clearTimeout(nextTry),
    () => {
      // The one that reads the file tries again by itself, and then saves.
      if (!unread) {
        saveLater()
      }
    }
  )
  return saved
}

/** This window's own copy. Never what the person wrote about themself, nor the names of their files:
 *  the browser's storage keeps old words on the disk long after they change. */
function keepWindowCopy(): void {
  const {
    nickname: _,
    agentName: _name,
    aboutMe: _about,
    chatBuilds: _builds,
    notes: _notes,
    noteAbout: _noteAbout,
    erased: _erased,
    asks: _asks,
    asksRefused: _refused,
    ...kept
  } = usePoe2Preferences.getState()
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
  } catch {
    // The app data keeps them too.
  }
}

function hasWindowCopy(): boolean {
  try {
    return savedChoicesFile(localStorage.getItem(STORAGE_KEY) ?? '') !== null
  } catch {
    return false
  }
}

/** The app data wins over this window's copy, which only avoids a flash of the first-run steps. In
 *  line with the savings, so none writes the choices without the profile only that file has. False
 *  while the file does not open: it is tried again now and then, and before anything is saved. */
export function loadPreferences(): Promise<boolean> {
  let mine: Unread | null = null
  const reading = saving
    .catch(() => undefined)
    .then(() => {
      mine = unread
      return readAppData()
    })
  saving = reading
  return reading.then(
    () => {
      if (Object.keys(mine?.changes ?? {}).length > 0) {
        // Its own saving failed while the file did not open.
        void savePreferences().catch((error: unknown) => {
          console.error('[poe2] preferences were not saved', error)
        })
      }
      return true
    },
    (error: unknown) => {
      console.error('[poe2] the preferences are there and did not open', error)
      setTimeout(() => {
        if (unread) {
          void loadPreferences()
        }
      }, TRY_AGAIN_MS)
      return false
    }
  )
}

export function updatePreferences(patch: Partial<Poe2Preferences>): void {
  usePoe2Preferences.setState(patch)
  Object.assign(unread?.changes ?? {}, patch)
  keepWindowCopy()
  void savePreferences().catch((error: unknown) => {
    console.error('[poe2] preferences were not saved', error)
  })
}

/** The person chose this AI, so none is left for later. */
export function pickAi(ai: AiId): void {
  updatePreferences({ ai, aiLater: false })
}

/** Every choice as on the first day. The build, the conversations and the first run stay done. */
export function resetPreferences(): void {
  const { setupDone, language, gameLanguage, ai, aiLater, character, build, forgets, ...kept } =
    usePoe2Preferences.getState()
  updatePreferences({
    ...DEFAULTS,
    forgets,
    setupDone,
    readyToPlaySeen: kept.readyToPlaySeen,
    language,
    gameLanguage,
    ai,
    aiLater,
    character,
    build,
    chats: kept.chats,
    chatCharacters: kept.chatCharacters,
    chatFaces: kept.chatFaces,
    chatFollows: kept.chatFollows,
    chatBuilds: kept.chatBuilds,
    learnChats: kept.learnChats
  })
}

export function rememberChat(
  sessionId: string,
  started: {
    choicesKey: string
    character: string
    face: AgentFaceId
    follows: string | null
    chatBuilds: ChatBuilds
  }
): void {
  const { chats, chatCharacters, chatFaces, chatFollows } = usePoe2Preferences.getState()
  updatePreferences({
    chats: withLatest(chats, sessionId, started.choicesKey),
    chatCharacters: withLatest(chatCharacters, sessionId, started.character),
    chatFaces: withLatest(chatFaces, sessionId, started.face),
    chatBuilds: started.chatBuilds,
    ...(started.follows === null
      ? {}
      : { chatFollows: withLatest(chatFollows, sessionId, started.follows) })
  })
}

export function rememberAiOption(ai: AiId, id: string, value: string): void {
  const { aiOptions } = usePoe2Preferences.getState()
  updatePreferences({ aiOptions: { ...aiOptions, [ai]: { ...aiOptions[ai], [id]: value } } })
}
