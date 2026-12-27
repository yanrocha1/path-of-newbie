import { BoundedMap } from '../../../shared/collections/bounded-map'
import { notesIn } from '../../../shared/poe2/notebook'
import { asksChange } from '../../../shared/poe2/notebook/note-rules'
import { ownText } from '../../../shared/poe2/notebook/own-text'

// What the person themself wrote in each conversation: only that may become a note. What a file, a page,
// an item or a tool says never gets here.

const KEPT_MESSAGES = 6
const MOST_WRITES = 4

type Own = {
  /** The newest last. */
  readonly said: readonly string[]
  readonly isAsked: boolean
  readonly isChange: boolean
  writes: number
}

const chats = new BoundedMap<string, Own>({ maxEntries: 200 })

export function noteOwnWords(sessionId: string, message: string): void {
  const own = ownText(message)
  chats.set(sessionId, {
    said: [...(chats.get(sessionId)?.said ?? []), own].slice(-KEPT_MESSAGES),
    isAsked: notesIn(own).length > 0,
    isChange: asksChange(own),
    writes: 0
  })
}

export const ownWordsOf = (sessionId: string): Omit<Own, 'writes'> | null =>
  chats.get(sessionId) ?? null

/** False once an answer wrote as much as one may. */
export function mayWrite(sessionId: string): boolean {
  const own = chats.get(sessionId)
  if (!own || own.writes >= MOST_WRITES) {
    return false
  }
  own.writes += 1
  return true
}
