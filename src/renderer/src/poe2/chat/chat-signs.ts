import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { localStatusFeed, useShownChatId } from '../windows/shown-chat'
import { useCompanionTabs } from './kept-chats'

/** What the history says of a conversation; nothing of one that is just kept. */
export type ChatSign = 'answering' | 'needs-you' | 'ready'

/** Each of these holds an AI's program open; the app keeps two at most (one-program.ts). */
const MOST_OTHERS = 2

/** Those that finished while another was on the screen, until they are opened. */
const useReady = create<{ ids: ReadonlySet<string>; worked: ReadonlySet<string> }>(() => ({
  ids: new Set(),
  /** Those that answered since the app opened. A question of the AI left from another day waits
   *  with no program open. */
  worked: new Set()
}))

export type Statuses = ReadonlyMap<string, string>

/** Who turned ready between two looks. The one on the screen never is: its answer is in sight. */
export function readyNow(
  ready: ReadonlySet<string>,
  before: Statuses,
  now: Statuses,
  shown: string | null
): ReadonlySet<string> {
  const next = new Set(ready)
  for (const [id, status] of now) {
    if (status === 'working') {
      next.delete(id)
    } else if (status === 'idle' && before.get(id) === 'working') {
      next.add(id)
    }
  }
  if (shown !== null) {
    next.delete(shown)
  }
  return next.size === ready.size && [...next].every((id) => ready.has(id)) ? ready : next
}

export function signOf(status: string | undefined, isReady: boolean): ChatSign | null {
  return status === 'working'
    ? 'answering'
    : status === 'attention'
      ? 'needs-you'
      : isReady
        ? 'ready'
        : null
}

const read = (): Statuses =>
  new Map([...localStatusFeed().getSnapshot()].map(([id, { status }]) => [id, status ?? 'unknown']))

let latest: { key: string; statuses: Statuses } = { key: '', statuses: new Map() }
/** The feed changes in place: this gives another map only when a status changed. */
function snapshot(): Statuses {
  const statuses = read()
  const key = [...statuses].map((one) => one.join()).join('|')
  latest = key === latest.key ? latest : { key, statuses }
  return latest.statuses
}
const listen = (listener: () => void): (() => void) => localStatusFeed().subscribe(listener)

/** Once, where the conversations live: keeps what finished while the person was elsewhere. */
export function useWatchReady(): void {
  const shown = useShownChatId()
  useEffect(() => localStatusFeed().activate(), [])
  useEffect(() => {
    let before = snapshot()
    const look = (): void => {
      const now = snapshot()
      const { ids } = useReady.getState()
      const next = readyNow(ids, before, now, shown)
      before = now
      if (next !== ids) {
        useReady.setState({ ids: next })
      }
      const { worked } = useReady.getState()
      const more = [...now].flatMap(([id, status]) => (status === 'working' ? [id] : []))
      if (more.some((id) => !worked.has(id))) {
        useReady.setState({ worked: new Set([...worked, ...more]) })
      }
    }
    look()
    return listen(look)
  }, [shown])
}

/** An AI is in the middle of an answer, in any of the conversations. */
export const useAnswering = (): boolean =>
  [...useSyncExternalStore(listen, snapshot).values()].includes('working')

export function useChatSigns(): ReadonlyMap<string, ChatSign> {
  const statuses = useSyncExternalStore(listen, snapshot)
  const ready = useReady((state) => state.ids)
  const tabs = useCompanionTabs()
  return useMemo(
    () =>
      new Map(
        tabs.flatMap(({ entityId }) => {
          const sign = signOf(statuses.get(entityId), ready.has(entityId))
          return sign ? [[entityId, sign] as const] : []
        })
      ),
    [tabs, statuses, ready]
  )
}

/** Two others hold both programs: a third would weigh on the game. */
export function isFull(
  signs: ReadonlyMap<string, ChatSign>,
  worked: ReadonlySet<string>,
  own: string | null
): boolean {
  return (
    [...signs].filter(
      ([id, sign]) =>
        id !== own && (sign === 'answering' || (sign === 'needs-you' && worked.has(id)))
    ).length >= MOST_OTHERS
  )
}

export function useTwoOthersAnswer(own: string | null): boolean {
  const worked = useReady((state) => state.worked)
  return isFull(useChatSigns(), worked, own)
}
