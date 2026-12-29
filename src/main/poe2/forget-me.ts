import { lstat, readdir } from 'node:fs/promises'
import path from 'node:path'
import { ipcMain, type Session } from 'electron'
import { POE2_FORGET_CHANNELS } from '../../shared/poe2/forget-me'
import { FLOATING_TERMINAL_WORKTREE_ID } from '../../shared/workspace/identity/floating-workspace-id'
import { acpInstructionRoots, removeTreeKeepingLinkTargets } from '../acp/launch/acp-instructions'
import { isOrcaAppWindowRenderer } from '../ipc/renderer-requests/app-restart-request'
import { forgetClaudeVersions } from './claude-versions/told-by-claude'
import { forgetOffers } from './paths/offer-path'
import { forgetInCopies } from './saved-data/erase-from-copies'
import { getStructuredAgentSessionHost } from '../native-chat/agent-session-wire/host/structured-agent-session-registry'

async function entriesOf(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).map((name) => path.join(folder, name))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  }
}

const isGone = (target: string): Promise<boolean> =>
  lstat(target).then(
    () => false,
    (error: NodeJS.ErrnoException) => error.code === 'ENOENT'
  )

/** Erases the instructions kept for each AI's launch. Only what was there before the stop goes: a
 *  program never runs without the file it was told to read. */
export async function eraseInstructionCopies(
  dataDirectory: string,
  stopChats: () => Promise<boolean>
): Promise<boolean> {
  const { files, folders } = acpInstructionRoots(dataDirectory)
  const copies = [...(await entriesOf(files)), ...(await entriesOf(folders))]
  if (!(await stopChats())) {
    return false
  }
  for (const copy of copies) {
    await removeTreeKeepingLinkTargets(copy)
  }
  return (await Promise.all(copies.map(isGone))).every(Boolean)
}

/** A program already running still has the old words in it. */
async function stopCompanionChats(): Promise<boolean> {
  const stopped = await getStructuredAgentSessionHost()?.sleepWorkspace(
    FLOATING_TERMINAL_WORKTREE_ID
  )
  return !stopped?.failures?.length
}

/** The browser's storage keeps a replaced value in its files. Emptying all of it, and not one page's
 *  part, is what makes it write them anew; the screen then puts its own choices back. Only this call
 *  does so: `clearData` empties the storage too, and leaves the old words in the files. */
export async function eraseStorageTraces(
  session: Pick<Session, 'clearStorageData'>
): Promise<boolean> {
  try {
    await session.clearStorageData({ storages: ['localstorage'] })
    return true
  } catch (error) {
    console.error('[poe2] the old storage files were not written anew', error)
    return false
  }
}

/** `others`: what each part of the app keeps of the person; false when something stayed. */
export function registerPoe2ForgetHandler(
  dataDirectory: () => string,
  others: readonly (() => Promise<boolean>)[]
): void {
  ipcMain.handle(POE2_FORGET_CHANNELS.eraseCopies, async (event): Promise<boolean> => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for PoE 2 forget IPC')
    }
    const traces = await eraseStorageTraces(event.sender.session)
    try {
      const erased = await Promise.all(
        [...others, forgetOffers, forgetClaudeVersions].map((erase) => erase())
      )
      await forgetInCopies(dataDirectory())
      const copies = await eraseInstructionCopies(dataDirectory(), stopCompanionChats)
      return copies && traces && erased.every(Boolean)
    } catch (error) {
      console.error('[poe2] the copies of the profile were not erased', error)
      return false
    }
  })
}
