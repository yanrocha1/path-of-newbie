import { useEffect, useMemo, useRef, useState } from 'react'
import { callStructuredAgentSession } from '@/runtime/native-chat/requests/structured-agent-session-call'
import type { NativeChatFindResult } from '../../../../shared/native-chat/find/native-chat-session-find'
import { usePoe2Preferences } from '../preferences/preferences-store'
import type { KeptChat } from './kept-chats'
import { readMessages } from './read-messages'

const WAIT_MS = 250
const AT_ONCE = 4
const NONE: ReadonlySet<string> = new Set()

const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase()

type Read = Map<string, Promise<string>>

/** The app's own search reads it all but needs every accent; people write without them. */
async function says(sessionId: string, query: string, read: Read): Promise<boolean> {
  const { totalMatches, match } = await callStructuredAgentSession<NativeChatFindResult>(
    { kind: 'local' },
    'agentSession.find',
    { sessionId, query, firstOnly: true }
  )
  if (totalMatches > 0 || match !== null) {
    return true
  }
  let words = read.get(sessionId)
  if (!words) {
    words = readMessages(sessionId).then((said) => plain(said.map(({ text }) => text).join('\n')))
    read.set(sessionId, words)
  }
  return (await words).includes(plain(query))
}

/** The conversations with these words in the name, in the build or in what was said. The names
 *  answer at once; the messages, as each conversation is read. */
export function useChatSearch(
  chats: readonly KeptChat[],
  written: string
): { found: readonly KeptChat[]; searching: boolean } {
  const query = written.trim()
  const characters = usePoe2Preferences((state) => state.chatCharacters)
  const [said, setSaid] = useState<{ query: string; ids: ReadonlySet<string>; done: boolean }>({
    query: '',
    ids: NONE,
    done: true
  })
  const readOnce = useRef<Read>(new Map())
  const ids = chats.map(({ tab }) => tab.entityId).join(' ')
  useEffect(() => {
    if (!query) {
      return
    }
    let isWanted = true
    const read = async (): Promise<void> => {
      const left = ids.split(' ').filter(Boolean)
      const matched = new Set<string>()
      const next = async (): Promise<void> => {
        for (let id = left.shift(); id !== undefined && isWanted; id = left.shift()) {
          // One that does not open is not found, and stops no other.
          if ((await says(id, query, readOnce.current).catch(() => false)) && isWanted) {
            matched.add(id)
            setSaid({ query, ids: new Set(matched), done: false })
          }
        }
      }
      await Promise.all(Array.from({ length: AT_ONCE }, next))
      if (isWanted) {
        setSaid({ query, ids: matched, done: true })
      }
    }
    const timer = setTimeout(() => void read(), WAIT_MS)
    return () => {
      isWanted = false
      clearTimeout(timer)
    }
  }, [query, ids])
  const inside = said.query === query ? said.ids : NONE
  const found = useMemo(() => {
    const wanted = plain(query)
    return wanted
      ? chats.filter(
          ({ tab, title }) =>
            inside.has(tab.entityId) ||
            plain(`${title} ${characters[tab.entityId] ?? ''}`).includes(wanted)
        )
      : chats
  }, [chats, characters, inside, query])
  return { found, searching: query !== '' && !(said.query === query && said.done) }
}
