import { useEffect, useEffectEvent } from 'react'
import {
  isToBeBorn,
  type Birth,
  type QuestionOrigin,
  type QuestionPlace
} from '../../../../shared/poe2/windows/question'
import { useAnswersTo, useSignInsOf } from '../accounts/accounts-store'
import { aiById } from '../ai/ai-registry'
import { useChatPlace } from '../chat/chat-place'
import { openPastChat } from '../chat/chat-selection'
import { currentChat } from '../chat/current-chat'
import { useKeptChats, type KeptChat } from '../chat/kept-chats'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useBirth } from './birth'
import { useWindows } from './windows-store'

/** Only a build's own conversation goes on; the others are there to be read. */
export function originOf(
  id: string,
  kept: readonly KeptChat[],
  isOpen: (chat: KeptChat) => boolean
): QuestionOrigin {
  const found = kept.find(({ tab }) => tab.entityId === id)
  return found
    ? { id, title: found.title, is: isOpen(found) ? 'open' : 'ended' }
    : { id, title: null, is: 'gone' }
}

/** Where the small window asks now, and what is known of the conversation its kept question came
 *  from. It also goes back to that one when the person says so there. */
export function useQuestionPlace(shownId: string | null): {
  place: QuestionPlace | null
  origin: QuestionOrigin | null
  birth: Birth | null
  signIns: number | null
} {
  const kept = useKeptChats()
  const picked = usePoe2Preferences((state) => state.ai)
  const known = usePoe2Preferences()
  const { id: place } = useChatPlace()
  const from = useWindows(({ state }) => state?.unsentFrom ?? null)
  // While the person changes AI, the conversation still says whose it is.
  const ai = kept.find(({ tab }) => tab.entityId === shownId)?.ai.id ?? picked
  const account = useAnswersTo(aiById(ai))
  const signIns = useSignInsOf(aiById(ai))
  const birth = useBirth((state) => state.birth)

  const isOpen = ({ tab, ai: itsAi }: KeptChat): boolean =>
    currentChat([tab], { ai: itsAi.id, selection: { kind: 'main' }, place }, known).chat !== null

  const open = useEffectEvent((id: string) => {
    const chat = kept.find(({ tab }) => tab.entityId === id)
    if (chat && isOpen(chat)) {
      openPastChat(chat.ai.id, id)
    }
  })
  useEffect(() => window.api.poe2Windows.onOpenChat((id) => open(id)), [])

  return {
    place: shownId ? { chat: shownId, ai, account } : null,
    // Of one that never came to exist nothing is known.
    origin: from && !isToBeBorn(from) ? originOf(from, kept, isOpen) : null,
    birth,
    signIns
  }
}
