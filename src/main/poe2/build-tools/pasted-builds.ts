import { BoundedMap } from '../../../shared/collections/bounded-map'
import { buildsInPage } from '../../../shared/poe2/build/page-builds'

const MOST_CHATS = 50
const MOST_IN_A_CHAT = 5

/** The codes and links the person sent in each conversation, the oldest first. The AI only says "the
 *  pasted one": it never writes an address, so nothing it read elsewhere can make the app open one. */
const pasted = new BoundedMap<string, readonly string[]>({
  maxEntries: MOST_CHATS,
  maxBytes: 16 * 1024 * 1024,
  sizeOf: (sources) => sources.reduce((sum, source) => sum + source.length, 0)
})

/** Told of each message the person sends to the AI. Only links the app already opens count. */
export function notePasted(sessionId: string, words: string): void {
  if (words.length < 12) {
    return
  }
  const found = buildsInPage(words).map(({ source }) => source)
  if (found.length > 0) {
    const before = (pasted.get(sessionId) ?? []).filter((source) => !found.includes(source))
    pasted.set(sessionId, [...before, ...found].slice(-MOST_IN_A_CHAT))
  }
}

export const pastedIn = (sessionId: string): readonly string[] => pasted.get(sessionId) ?? []
