import type { IpcMainInvokeEvent } from 'electron'
import { isTrustedUIRendererMainFrame } from '../../ipc/ui'

export function onlyApp(event: IpcMainInvokeEvent): void {
  if (!isTrustedUIRendererMainFrame(event)) {
    throw new Error('Blocked by Path of Newbie: only the app window may do this')
  }
}

/** An error of the disk says where the file is, with the person's name in it: only its code goes on. */
export async function quietly<T>(work: Promise<T>): Promise<T> {
  try {
    return await work
  } catch (error) {
    throw new Error(`Not done: ${(error as NodeJS.ErrnoException).code ?? 'unknown'}`)
  }
}
