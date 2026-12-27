import { COMPANION_ATLAS_FILE } from '../../../../shared/poe2/companion-choices'
import { companionPath } from './companion-path'

export type AtlasNow = { told: string; isOpen: boolean } | null
let atlasNow: () => AtlasNow = () => null
/** Until it is emptied once, an earlier run may have left a summary there. */
let atlasOnDisk = true

/** Asked at each save: the Atlas changes during a conversation, and null says not to tell of it. */
export function tellOfAtlas(read: () => AtlasNow): void {
  atlasNow = read
}

export const atlasToTell = (): AtlasNow => atlasNow()

/** Whether the last save left nothing of the Atlas for the AI. */
export const isAtlasSummaryEmpty = (): boolean => !atlasOnDisk

/** With nothing to tell, the summary is emptied: it may have names that are hidden now. */
export async function writeAtlas(told: string | null): Promise<void> {
  if (told === null && !atlasOnDisk) {
    return
  }
  const filePath = await companionPath(COMPANION_ATLAS_FILE)
  atlasOnDisk = true
  await window.api.fs.writeFile({ filePath, content: told ?? '' })
  atlasOnDisk = told !== null
}
