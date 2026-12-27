import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import {
  POE2_SAVED_DATA_CHANNELS,
  type SavedPart,
  type SavedProblem
} from '../../../shared/poe2/saved-data'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import { copyTime } from './safe-copies'
import { readSafeState, saveSafeState, type Aside, type SafeState } from './safe-state'
import { partOf as knownPart } from './saved-files'

function onlyApp(event: IpcMainInvokeEvent, args: readonly unknown[]): void {
  if (!isOrcaAppWindowRenderer(event.sender)) {
    throw new Error('Unauthorized renderer for PoE 2 saved data IPC')
  }
  if (args.length > 0) {
    throw new Error('Blocked by Path of Newbie: this takes nothing')
  }
}

const partOf = (file: string): SavedPart => knownPart(file) ?? 'accounts'
const isUnseen = ({ isSeen }: Aside): boolean => !isSeen

/** One line for each part, however many of its files did not open. */
export function savedProblems({ aside, goBack }: SafeState): SavedProblem[] {
  const byPart = new Map<SavedPart, SavedProblem>()
  for (const { file, copy, isBack, isNewer } of goBack.length > 0 ? [] : aside.filter(isUnseen)) {
    const part = partOf(file)
    const before = byPart.get(part)
    const copyFrom = copy === null || isNewer ? null : copyTime(copy)
    byPart.set(part, {
      part,
      copyFrom: before?.copyFrom ?? copyFrom,
      isBack: isBack && (before?.isBack ?? true)
    })
  }
  return [...byPart.values()]
}

/** The screen cannot say which file nor which copy: it only answers what main already found. */
export function registerPoe2SavedDataHandlers(folder: string, restart: () => Promise<void>): void {
  ipcMain.handle(POE2_SAVED_DATA_CHANNELS.get, async (event, ...args: unknown[]) => {
    onlyApp(event, args)
    return savedProblems(await readSafeState(folder))
  })
  ipcMain.handle(POE2_SAVED_DATA_CHANNELS.goBack, async (event, ...args: unknown[]) => {
    onlyApp(event, args)
    const state = await readSafeState(folder)
    const goBack = state.aside
      .filter((one) => isUnseen(one) && !one.isBack && !one.isNewer)
      .flatMap(({ file, copy }) => (copy === null ? [] : [{ file, copy }]))
    if (goBack.length === 0) {
      return false
    }
    await saveSafeState(folder, { ...state, goBack })
    try {
      await restart()
    } catch (error) {
      // Asked again on this screen, and not done behind the person's back some other day.
      await saveSafeState(folder, state)
      throw error
    }
    return true
  })
  ipcMain.handle(POE2_SAVED_DATA_CHANNELS.leave, async (event, ...args: unknown[]) => {
    onlyApp(event, args)
    const state = await readSafeState(folder)
    await saveSafeState(folder, {
      ...state,
      aside: state.aside.map((one) => ({ ...one, isSeen: true }))
    })
  })
}
