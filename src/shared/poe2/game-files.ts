// poe2: what the AI may read on this PC. Only the person's click changes it, and only main reads files.

export const GAME_FILES_MODES = ['off', 'game', 'chosen'] as const
/** Nothing, only the game's own folders, or only the ones the person picked. */
export type GameFilesMode = (typeof GAME_FILES_MODES)[number]

export function isGameFilesMode(value: unknown): value is GameFilesMode {
  return GAME_FILES_MODES.some((mode) => mode === value)
}

export type GameFilesState = {
  readonly mode: GameFilesMode
  /** The game's folders found on this PC, for the person to see; the AI never gets full paths. */
  readonly gameFolders: readonly string[]
  /** The folders the person picked. */
  readonly folders: readonly string[]
  /** The conversation whose AI wanted to read while it was off, until the person answers. */
  readonly askedBy: string | null
}

export type FolderRefusal = 'too-wide' | 'system' | 'private' | 'network' | 'not-found' | 'too-many'

export type AddFolderResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: FolderRefusal | 'cancelled' }

/** The whole list of what the screen may ask of main; reading has no channel. */
export const GAME_FILES_REQUESTS = {
  getState: 'poe2-game-files:get-state',
  setMode: 'poe2-game-files:set-mode',
  addFolder: 'poe2-game-files:add-folder',
  removeFolder: 'poe2-game-files:remove-folder',
  dismiss: 'poe2-game-files:dismiss'
} as const

export const GAME_FILES_CHANGED = 'poe2-game-files:changed'

export type Poe2GameFilesApi = {
  getState: () => Promise<GameFilesState>
  setMode: (mode: GameFilesMode) => Promise<void>
  /** Opens the system's folder picker; the screen never sends a path of its own to add. */
  addFolder: () => Promise<AddFolderResult>
  removeFolder: (folder: string) => Promise<void>
  /** "Not now" to the AI's request. */
  dismiss: () => Promise<void>
  onChanged: (callback: (state: GameFilesState) => void) => () => void
}

export const GAME_FILE_TOOLS = ['list_files', 'read_file', 'search_files'] as const
export type GameFileTool = (typeof GAME_FILE_TOOLS)[number]

/** The server name Claude and OpenCode put in front of each tool. */
export const GAME_FILES_SERVER = 'game_files'

const SPELLINGS = [`mcp__${GAME_FILES_SERVER}__`, `${GAME_FILES_SERVER}_`, 'dynamic/', '']

/** The tool behind the name a conversation shows: Claude's, OpenCode's, ChatGPT's or the bare one. */
export function toolAmong<T extends string>(tools: readonly T[], name: string): T | null {
  return tools.find((tool) => SPELLINGS.some((prefix) => name === `${prefix}${tool}`)) ?? null
}

export const gameFileTool = (name: string): GameFileTool | null => toolAmong(GAME_FILE_TOOLS, name)

/** First line of every answer that really carries something from the PC; the screen says "Read" only
 *  then. A list of files names none. */
export function readReceipt(names: readonly string[]): string {
  return `[game-files read] ${JSON.stringify(names)}`
}

const RECEIPT = /\[game-files read\] (\[.*?\])(?=\\n|\n|$)/

/** The files an answer says were read; empty for a list, null when nothing was. An AI program may
 *  hand the answer back wrapped in JSON. */
export function filesRead(output: string): string[] | null {
  const list = RECEIPT.exec(output)?.[1]
  for (const text of list ? [list, list.replace(/\\(["\\])/g, '$1')] : []) {
    try {
      const names: unknown = JSON.parse(text)
      if (Array.isArray(names)) {
        return names.filter((name) => typeof name === 'string')
      }
    } catch {
      // The other spelling is tried next.
    }
  }
  return null
}
