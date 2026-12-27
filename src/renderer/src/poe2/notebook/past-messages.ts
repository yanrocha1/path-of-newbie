import { EVERY_AI } from '../ai/ai-registry'
import { whyChatEnded } from '../../../../shared/poe2/companion-choices'
import { MOST_PARTS, PART_LETTERS } from '../../../../shared/poe2/notebook/learning'
import { isSuggested } from '../../../../shared/poe2/notebook/suggested'
import { companionTabs } from '../chat/current-chat'
import { isChatWith } from '../chat/kept-chats'
import { readOwnMessages } from '../chat/read-messages'
import { usePoe2Preferences } from '../preferences/preferences-store'

/** Twice what all the parts take: much of it repeats or says too little. */
export const ENOUGH_LETTERS = MOST_PARTS * PART_LETTERS * 2

const lettersOf = (texts: readonly string[]): number =>
  texts.reduce((sum, text) => sum + text.length, 0)

/** What the person wrote in the conversations the app keeps, the newest first. Read here, and nothing of
 *  what they asked to be forgotten, nor the app's own suggestions they sent as they came. */
export async function pastMessages(signal?: AbortSignal): Promise<readonly string[]> {
  const known = usePoe2Preferences.getState()
  const chats = companionTabs()
    .filter((tab) => EVERY_AI.some(({ agent }) => isChatWith(agent)(tab)))
    .filter(({ entityId }) => whyChatEnded(known.chats[entityId], known) !== 'forgot')
    .toSorted((a, b) => b.createdAt - a.createdAt)
  const all: string[] = []
  for (const { entityId } of chats) {
    signal?.throwIfAborted()
    const room = ENOUGH_LETTERS - lettersOf(all)
    if (room <= 0) {
      break
    }
    try {
      const own = await readOwnMessages(entityId, (texts) => lettersOf(texts) >= room)
      all.push(...own.filter((text) => !isSuggested(known.suggested, text)))
    } catch (error) {
      // The others still say something.
      console.error('[poe2] a conversation was not read for the notebook', error)
    }
  }
  return all
}
