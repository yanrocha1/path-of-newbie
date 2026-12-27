import { toPoe2BuildErrorCode, type Poe2BuildImportResult } from '../../../shared/poe2/build'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'

export function assertAppRenderer(sender: Electron.WebContents): void {
  if (!isOrcaAppWindowRenderer(sender)) {
    throw new Error('Unauthorized renderer for PoE 2 build IPC')
  }
}

export function failureResult(error: unknown): Poe2BuildImportResult {
  return { ok: false, error: { code: toPoe2BuildErrorCode(error) } }
}

export const LONGEST_ID = 80

/** What the disk says of an error names folders of this PC: that stays here. */
export async function withoutPlaces<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    console.error('[poe2] the build could not be handled', error)
    throw new Error('Path of Newbie could not do this with the build now')
  }
}
