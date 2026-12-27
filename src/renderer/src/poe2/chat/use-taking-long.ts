import { useEffect, useState } from 'react'
import type { AgentJournalRenderItem } from '../../../../shared/agent-session/journal/agent-session-journal-types'
import { localReader } from '../windows/shown-chat'

/** The same for every AI: one that thinks for long is not one that stopped. */
const SILENT_MS = 180_000

type Items = readonly AgentJournalRenderItem[]

/** A program that tries again only writes of its own state: that is no news of the answer. */
const newsIn = (items: Items): Items =>
  items.filter(({ body }) => body.kind !== 'status' && body.kind !== 'turn')
const isSame = (one: Items, other: Items): boolean =>
  one.length === other.length && one.every((item, index) => item === other[index])

/** A tool at work, or a question to the person: the AI is not the one to wait for. */
const isWaiting = (items: Items): boolean =>
  items.some(({ body }) =>
    body.kind === 'tool-call'
      ? body.state === 'running'
      : (body.kind === 'approval' || body.kind === 'question') &&
        body.resolution.state === 'pending'
  )

/** The rows of the answer: another list only when something of it came. */
function useNews(working: boolean, sessionId: string): Items {
  const [news, setNews] = useState<Items>([])
  useEffect(() => {
    if (!working) {
      return
    }
    const reader = localReader(sessionId)
    const look = (): void => {
      const now = newsIn(reader.getSnapshot().state.items)
      setNews((before) => (isSame(before, now) ? before : now))
    }
    look()
    return reader.subscribe(look)
  }, [working, sessionId])
  return news
}

/** Whether nothing of the answer has come for minutes. The AI's program may retry in silence forever. */
export function useTakingLong(working: boolean, sessionId: string): boolean {
  const [long, setLong] = useState(false)
  const news = useNews(working, sessionId)
  useEffect(() => {
    if (!working || isWaiting(news)) {
      return
    }
    const timer = setTimeout(() => setLong(true), SILENT_MS)
    return () => {
      clearTimeout(timer)
      setLong(false)
    }
  }, [working, news])
  return long
}
