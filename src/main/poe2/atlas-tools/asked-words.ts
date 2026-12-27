import { BoundedMap } from '../../../shared/collections/bounded-map'

// The person's last message in each conversation, for the window to see whether a button of the Atlas
// wrote it: a route asked for one tree may change no other.

/** What a button writes is far shorter. */
const LONGEST = 400
const said = new BoundedMap<string, string>({ maxEntries: 200 })

export const noteAtlasWords = (sessionId: string, words: string): void => {
  said.set(sessionId, words.length > LONGEST ? '' : words)
}

export const atlasWordsOf = (sessionId: string): string => said.get(sessionId) ?? ''
