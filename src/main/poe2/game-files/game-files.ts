import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import {
  isGameFilesMode,
  type AddFolderResult,
  type GameFilesMode,
  type GameFilesState
} from '../../../shared/poe2/game-files'
import {
  checkFolder,
  findGameFolders,
  freeName,
  type AllowedFolder,
  type PersonFolders
} from './allowed-folders'
import { buildFileIn, runFileTool } from './file-tools'
import { FileRefused, samePath } from './folder-jail'

/** In the app's data, outside the one folder the screen may write to. */
export const PERMISSION_FILE = 'game-files-permission.json'
const MAX_FOLDERS = 8
const MAX_CALLS_A_MINUTE = 60

/** The button is on the screen: nothing else is to be asked of the player. */
export const READING_OFF =
  'The player has not allowed reading files on this PC. The app is now showing them a button to allow it. Do not call this tool again until they answer. Answer all you can without the files, and say in one short sentence what you would read and why.'
const NONE_FOUND =
  'No Path of Exile 2 folder was found on this PC. The player can pick one in the app, in "Ajustes" ("Settings").'

export type FileAnswer = { text: string; ok: boolean }

type Permission = { mode: GameFilesMode; folders: readonly string[] }

function savedPermission(file: string): Permission {
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8')) as Partial<Record<string, unknown>> | null
    const { mode, folders } = saved ?? {}
    if (
      isGameFilesMode(mode) &&
      Array.isArray(folders) &&
      folders.every((folder) => typeof folder === 'string')
    ) {
      return { mode, folders: folders.slice(0, MAX_FOLDERS) }
    }
  } catch {
    // Missing or damaged: nothing is allowed.
  }
  return { mode: 'off', folders: [] }
}

/** Holds what the person allowed and does the reading; the AI only ever gets text back. */
export class GameFiles {
  private readonly file: string
  private permission: Permission
  private askedBy: string | null = null
  /** Goes up with each change, so a read already under way hands nothing over after a cut. */
  private version = 0
  private calls: number[] = []

  constructor(
    private readonly options: {
      userDataDir: string
      person: PersonFolders
      onChanged?: (state: GameFilesState) => void
      /** The folders the AI may read without asking, after each change. */
      onFolders?: (folders: readonly string[]) => void
      /** What the conversation's own mode says of these tools: full access opens the game's folders,
       *  and a warning the person has not read yet closes them. */
      ofChat?: (sessionId: string) => 'open' | 'closed' | null
    }
  ) {
    this.file = path.join(options.userDataDir, PERMISSION_FILE)
    this.permission = savedPermission(this.file)
  }

  async state(): Promise<GameFilesState> {
    return {
      mode: this.permission.mode,
      folders: this.permission.folders,
      gameFolders: (await findGameFolders(this.options.person)).map((folder) => folder.real),
      askedBy: this.askedBy
    }
  }

  async setMode(mode: GameFilesMode): Promise<void> {
    await this.change({ ...this.permission, mode })
  }

  /** `folder` comes from the system's own picker, never from the screen or the AI. */
  async addFolder(folder: string): Promise<AddFolderResult> {
    const checked = await checkFolder(folder, this.options.person)
    if ('refused' in checked) {
      return { ok: false, reason: checked.refused }
    }
    const folders = this.permission.folders.filter((each) => !samePath(each, checked.real))
    if (folders.length >= MAX_FOLDERS) {
      return { ok: false, reason: 'too-many' }
    }
    await this.change({ mode: 'chosen', folders: [...folders, checked.real] })
    return { ok: true }
  }

  async removeFolder(folder: string): Promise<void> {
    await this.change({
      ...this.permission,
      folders: this.permission.folders.filter((each) => each !== folder)
    })
  }

  async dismiss(): Promise<void> {
    this.askedBy = null
    await this.announce()
  }

  async run(tool: string, args: unknown, sessionId: string): Promise<FileAnswer> {
    try {
      const text = await this.reading(sessionId, (folders, stillAllowed) =>
        runFileTool(tool, args, folders, stillAllowed)
      )
      return { text, ok: true }
    } catch (error) {
      // Only our own sentences reach the AI: a system error carries full paths.
      return {
        text: error instanceof FileRefused ? error.message : 'The file could not be read.',
        ok: false
      }
    }
  }

  /** A build file for the app itself to read, under the same leave as the tools. */
  buildFile(asked: string, sessionId: string): Promise<{ fileName: string; text: string }> {
    return this.reading(sessionId, (folders) => buildFileIn(asked, folders))
  }

  /** The person's choice and what the conversation's own mode says of it. */
  modeFor(sessionId: string): GameFilesMode {
    const ofChat = this.options.ofChat?.(sessionId) ?? null
    const { mode } = this.permission
    return ofChat === 'closed' ? 'off' : ofChat === 'open' && mode === 'off' ? 'game' : mode
  }

  private async reading<T>(
    sessionId: string,
    read: (folders: readonly AllowedFolder[], stillAllowed: () => void) => Promise<T>
  ): Promise<T> {
    const { version } = this
    const modeNow = (): GameFilesMode => this.modeFor(sessionId)
    const stillAllowed = (): void => {
      if (this.version !== version || modeNow() === 'off') {
        throw new FileRefused(READING_OFF)
      }
    }
    if (modeNow() === 'off') {
      this.askedBy = sessionId
      await this.announce()
    }
    stillAllowed()
    this.countCall()
    const folders = await this.allowedFolders(modeNow())
    if (folders.length === 0) {
      throw new FileRefused(NONE_FOUND)
    }
    const found = await read(folders, stillAllowed)
    stillAllowed()
    return found
  }

  private countCall(): void {
    const now = Date.now()
    this.calls = this.calls.filter((at) => now - at < 60_000)
    if (this.calls.length >= MAX_CALLS_A_MINUTE) {
      throw new FileRefused('Too many reads in a row. Answer with what you already have.')
    }
    this.calls.push(now)
  }

  /** Checked again on every call: a folder may have become a link to somewhere else. */
  private async allowedFolders(
    mode: GameFilesMode = this.permission.mode
  ): Promise<AllowedFolder[]> {
    if (mode === 'off') {
      return []
    }
    if (mode === 'game') {
      return findGameFolders(this.options.person)
    }
    const allowed: AllowedFolder[] = []
    for (const folder of this.permission.folders) {
      const checked = await checkFolder(folder, this.options.person)
      if ('real' in checked && samePath(checked.real, folder)) {
        allowed.push({
          name: freeName(path.basename(folder), allowed),
          real: folder,
          place: 'a folder the player picked'
        })
      }
    }
    return allowed
  }

  private async change(next: Permission): Promise<void> {
    // In memory first, so a cut counts even when the disk refuses the file.
    this.permission = next
    this.version++
    this.askedBy = null
    try {
      const draft = `${this.file}.tmp`
      writeFileSync(draft, JSON.stringify(next), 'utf8')
      renameSync(draft, this.file)
    } catch (error) {
      this.permission = { ...next, mode: 'off' }
      throw error
    } finally {
      await this.announce()
    }
  }

  /** Tells who decides for the AI's other tools which folders need no question. */
  async announceFolders(): Promise<void> {
    this.options.onFolders?.((await this.allowedFolders()).map((folder) => folder.real))
  }

  private async announce(): Promise<void> {
    await this.announceFolders()
    this.options.onChanged?.(await this.state())
  }
}

let current: GameFiles | null = null

export function setGameFiles(gameFiles: GameFiles | null): void {
  current = gameFiles
}

/** What each AI's own door calls. Without the app's permission holder nothing is read. */
export async function runGameFileTool(
  tool: string,
  args: unknown,
  sessionId: string
): Promise<FileAnswer> {
  return current
    ? current.run(tool, args, sessionId)
    : { text: 'Files cannot be read now.', ok: false }
}

/** The same door, for the build the AI puts in use: the app reads it, and the AI gets none of it. */
export function readBuildFile(
  asked: string,
  sessionId: string
): Promise<{ fileName: string; text: string }> {
  if (!current) {
    throw new FileRefused('Files cannot be read now.')
  }
  return current.buildFile(asked, sessionId)
}

/** Whether that conversation may read the folder of the game. */
export const isGameFolderOpen = (sessionId: string): boolean =>
  current?.modeFor(sessionId) === 'game'
