import { constants } from 'node:fs'
import { access, mkdir, readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import type { AgentSessionRecord } from '../../shared/agent-session/lifecycle/agent-session-record'
import { readAtlasTold } from '../../shared/poe2/atlas/atlas-told'
import { readSummary } from '../../shared/poe2/build/build-summary'
import {
  beganBeforeForget,
  chatsBefore,
  COMPANION_ATLAS_FILE,
  COMPANION_BUILD_FILE,
  COMPANION_PREFERENCES_FILE,
  companionChoices,
  companionInstructions,
  companionUpdate,
  savedChoicesFile,
  type CompanionChoices
} from '../../shared/poe2/companion-choices'
import { notebookTold, savedMarks, savedNotebook } from '../../shared/poe2/notebook'
import { isSuggested } from '../../shared/poe2/notebook/suggested'
import { playerProfile } from '../../shared/poe2/player'

export class CompanionFolderUnavailable extends Error {
  constructor(options?: ErrorOptions) {
    super("The conversation's own folder can't be used, so the AI was not started.", options)
  }
}

/** The AI's own folder inside the app data. Throws rather than ever answering with another folder. */
export async function ensureCompanionFolder(folder: string, appData: string): Promise<string> {
  try {
    await mkdir(folder, { recursive: true })
    await access(folder, constants.R_OK | constants.W_OK)
    const inside = path.relative(await realpath(appData), await realpath(folder))
    // A link could lead to the player's own files.
    if (inside && !inside.startsWith('..') && !path.isAbsolute(inside)) {
      return folder
    }
  } catch (error) {
    throw new CompanionFolderUnavailable({ cause: error })
  }
  throw new CompanionFolderUnavailable()
}

/** A conversation that began in another folder is refused, not moved. */
export function assertCompanionFolder(folder: string, pinned: string | undefined): string {
  if (pinned !== undefined && path.resolve(pinned) !== path.resolve(folder)) {
    throw new CompanionFolderUnavailable()
  }
  return folder
}

export class ConversationForgotten extends Error {
  constructor() {
    super('This conversation began before the player asked to be forgotten, so it cannot go on.')
  }
}

/** The conversation this launch goes on with; null for a new one. */
export function companionChatGoingOn(
  record: Pick<AgentSessionRecord, 'sessionId' | 'providerHandleChain' | 'forkedFrom'>
): string | null {
  return record.providerHandleChain.length > 0 || record.forkedFrom ? record.sessionId : null
}

const READS = 4
const READ_AGAIN_MS = 100
const aMoment = (): Promise<void> => new Promise((done) => setTimeout(done, READ_AGAIN_MS))

/** Null until the player's choices are saved; the strict ones apply until then. `damaged` when they
 *  were saved and cannot be read: whether the player asked to be forgotten is then unknown. */
async function readSavedChoices(folder: string): Promise<{ saved: unknown; damaged: boolean }> {
  try {
    const text = await readFile(path.join(folder, COMPANION_PREFERENCES_FILE), 'utf8')
    const saved = savedChoicesFile(text)
    return { saved, damaged: saved === null }
  } catch (error) {
    return { saved: null, damaged: (error as NodeJS.ErrnoException).code !== 'ENOENT' }
  }
}

/** What the player chose, or the strict choices while the file cannot be read. */
export async function readCompanionChoices(folder: string): Promise<CompanionChoices> {
  return companionChoices((await readSettledChoices(folder)).saved)
}

/** The same, but not from the middle of a save: marking points of the Atlas saves often. */
async function readSettledChoices(folder: string): ReturnType<typeof readSavedChoices> {
  for (let read = 1; ; read += 1) {
    const choices = await readSavedChoices(folder)
    if (!choices.damaged || read === READS) {
      return choices
    }
    await aMoment()
  }
}

/** What the player asked to be called; empty when they did not say. */
export async function readNickname(folder: string): Promise<string> {
  return playerProfile((await readSavedChoices(folder)).saved).nickname
}

/** Whether these words are a suggestion of the app that the player sent as it came. */
export async function wasSuggested(folder: string, words: string): Promise<boolean> {
  return isSuggested(savedMarks((await readSavedChoices(folder)).saved, 'suggested'), words)
}

/** The choices name the Atlas they were saved with; without a name there is none to tell of. */
export async function readAtlasNow(
  folder: string
): Promise<{ told: string | null; isOpen: boolean }> {
  for (let read = 1; read <= READS; read += 1) {
    const { saved, damaged } = await readSavedChoices(folder)
    const { atlas: key, atlasOpen }: { atlas?: unknown; atlasOpen?: unknown } =
      saved && typeof saved === 'object' ? saved : {}
    if (!damaged && (typeof key !== 'string' || !key)) {
      break
    }
    const raw = await readFile(path.join(folder, COMPANION_ATLAS_FILE), 'utf8').catch(() => null)
    const told = typeof key === 'string' ? readAtlasTold(raw, key) : null
    if (told !== null) {
      return { told, isOpen: atlasOpen === true }
    }
    if (read < READS) {
      // The two files are written one after the other: between them they do not match.
      await aMoment()
    }
  }
  return { told: null, isOpen: false }
}

/** The build's summary for these choices; null when there is none, or it is of another build. */
async function readBuildNow(folder: string, choices: CompanionChoices): Promise<string | null> {
  if (choices.character !== 'build') {
    return null
  }
  // Without it the AI is told it knows nothing of the character.
  const file = path.join(folder, COMPANION_BUILD_FILE)
  return readSummary(await readFile(file, 'utf8').catch(() => null), choices.build)
}

/** What a conversation that goes on is told of the choices as they are now, and the ones it goes on
 *  from. No `told` while they cannot be read, or while the build's own file is still being saved. */
export async function readCompanionNow(
  folder: string,
  sessionId: string
): Promise<{ told: string | null; before: readonly string[]; notebook: string | null }> {
  const { saved } = await readSettledChoices(folder)
  if (saved === null) {
    return { told: null, before: [], notebook: null }
  }
  const choices = companionChoices(saved)
  const build = await readBuildNow(folder, choices)
  return {
    told:
      choices.character === 'build' && build === null
        ? null
        : companionUpdate(choices, build, playerProfile(saved)),
    before: chatsBefore(saved, sessionId),
    notebook: notebookTold(savedNotebook(saved))
  }
}

/** Read at every launch, so the AI starts from the player's current choices. `goingOn` names a
 *  conversation that already has a past: one from before a "forget me" is refused here, whatever
 *  asked for it, because its program would send the forgotten words again. So is any of them while
 *  the choices cannot be read. */
export async function readCompanionInstructions(
  folder: string,
  goingOn: string | null = null,
  /** False for the AI that has only the app's own tools. */
  worksOnPc = true,
  sameBeginning = false
): Promise<string> {
  const { saved, damaged } = await readSettledChoices(folder)
  if (goingOn !== null && (damaged || beganBeforeForget(saved, goingOn))) {
    throw new ConversationForgotten()
  }
  const choices = companionChoices(saved)
  const notebook = savedNotebook(saved)
  return companionInstructions(
    choices,
    await readBuildNow(folder, choices),
    playerProfile(saved),
    (await readAtlasNow(folder)).told,
    // One that begins has nothing to unlearn.
    goingOn === null && !notebook.notes?.length ? null : notebookTold(notebook),
    worksOnPc,
    sameBeginning
  )
}
