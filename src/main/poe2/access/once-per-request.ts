import { BoundedMap } from '../../../shared/collections/bounded-map'
import type { AiAccessMode } from '../../../shared/poe2/ai-access'
import { chatMode } from './ai-access'

// The changes of the app with a way back that the AI makes at once. Whether the person asked is for the
// AI to tell; the app counts one of each kind for each message of theirs, and a second one asks.

export type ChangeAtOnce = 'filter' | 'filter-version' | 'route' | 'jewel' | 'build'

const AT_ONCE: Readonly<Record<AiAccessMode, readonly ChangeAtOnce[]>> = {
  ask: [],
  'accept-edits': ['filter', 'filter-version', 'route', 'jewel'],
  auto: ['filter', 'filter-version', 'route', 'jewel'],
  'full-access': ['filter', 'filter-version', 'route', 'jewel', 'build']
}

type Request = { readonly id: string; readonly taken: Set<ChangeAtOnce> }
const requests = new BoundedMap<string, Request>({ maxEntries: 200 })

/** The same message handed over again, as after a program that fell, is no new request. */
export function personAsks(sessionId: string, messageId: string): void {
  if (requests.get(sessionId)?.id !== messageId) {
    requests.set(sessionId, { id: messageId, taken: new Set() })
  }
}

export type Turn = {
  /** Nothing was changed after all, so it still may. */
  readonly giveBack: () => void
}

/** Taken before the change begins: two calls at the same time never both go through. Null when the
 *  person has to click. */
export function takeTurn(sessionId: string, kind: ChangeAtOnce): Turn | null {
  const request = requests.get(sessionId)
  if (!request || request.taken.has(kind) || !AT_ONCE[chatMode(sessionId)].includes(kind)) {
    return null
  }
  request.taken.add(kind)
  return { giveBack: () => void request.taken.delete(kind) }
}
