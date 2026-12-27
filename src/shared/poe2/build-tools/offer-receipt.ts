import { isOfferedId } from '../paths/path-ipc'

export const OFFER_MARK = '[build offered]'
/** First line of the tool's answer; the conversation puts the card where it is. */
export const offerReceipt = (id: string): string => `${OFFER_MARK} ${id}`

/** Only an id in the shape the app gives: whatever else is in an answer never becomes a card. */
export function offerIn(output: string): string | null {
  const id = /\[build offered\] ([0-9a-f-]{36})(?![0-9a-f-])/.exec(output)?.[1]
  return isOfferedId(id) ? id : null
}
