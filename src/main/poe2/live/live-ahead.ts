import type { LiveTold } from '../../../shared/poe2/live/live-told'
import { readCompanionChoices } from '../companion-folder'

type Source = (withBuild: boolean) => Promise<LiveTold | null>
let source: Source | null = null

export function tellLiveFrom(from: Source): void {
  source = from
}

/** The person's character as they are now, for the AI; null when they did not let it know. Read only
 *  when they send a message. */
export async function readLiveAhead(folder: string): Promise<LiveTold | null> {
  if (!source) {
    return null
  }
  const { character } = await readCompanionChoices(folder)
  return source(character === 'build')
}
