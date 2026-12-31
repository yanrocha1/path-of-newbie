import type { KeptFiles } from '../../../../shared/poe2/build'

/** Several files the person picked at once are no build yet: the conversation puts them together. */
let taker: (files: KeptFiles) => void = () => {}
export function giveFilesTo(take: (files: KeptFiles) => void): void {
  taker = take
}
export const takeFiles = (files: KeptFiles): void => taker(files)

/** Several files of the game's folder become one build in the conversation. */
export async function keepFoundFiles(ids: readonly string[]): Promise<void> {
  try {
    takeFiles(await window.api.poe2Build.keepFound(ids))
  } catch (error) {
    console.error('[poe2] the files of the planner were not read', error)
    taker({ ids: [], out: ids.map(() => ({ name: '', why: 'broken' })) })
  }
}
