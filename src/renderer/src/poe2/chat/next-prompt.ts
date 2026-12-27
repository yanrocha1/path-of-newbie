import { useCallback, useEffect, useLayoutEffect } from 'react'
import { create } from 'zustand'
import type { AgentSessionPromptSuggestion } from '../../../../shared/agent-session/agent-session-wire'
import { withoutCampaignNames } from '../../../../shared/poe2/leveling/spoiler-names'
import { activeAccount, useAccountsState, usedPercent } from '../accounts/accounts-store'
import type { AiEntry } from '../ai/ai-registry'
import { useItemHere } from '../copied-item/use-item-here'
import { useLive } from '../live/live-store'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { useChatVisible } from '../shell/use-chat-visible'
import { localReader } from '../windows/shown-chat'
import { limitLevel } from './accounts/nearest-limit'
import { useChatPlace } from './chat-place'
import { useNextPromptWanted } from './next-prompt-wanted'
import { tookSuggestion } from './notebook'

const MOST_LETTERS = 160
const KEPT_IDS = 50

/** `past`: suggestions of a conversation, character or build that left the screen. `questions`: how many
 *  of the app's own questions are open over the field. */
const useNextPrompt = create<{ past: readonly string[]; questions: number }>(() => ({
  past: [],
  questions: 0
}))

/** Also for one whose conversation went on: a new message answers it. */
export const isPast = (id: string): void =>
  useNextPrompt.setState(({ past }) => ({ past: [...past, id].slice(-KEPT_IDS) }))

/** Goes inside each question the app puts over the field: the suggestion waits for its answer. */
export function QuestionOverField(): null {
  useLayoutEffect(() => {
    const add = (more: number): void =>
      useNextPrompt.setState(({ questions }) => ({ questions: questions + more }))
    add(1)
    return () => add(-1)
  }, [])
  return null
}

/** The suggestion as it may be shown, or null. The AI has the same rules; this does not trust it. */
export function fitNextPrompt(text: string, spoilers: boolean): string | null {
  const line = text.trim()
  const isShort = line.length > 0 && line.length <= MOST_LETTERS && !/[\r\n]/.test(line)
  const isSafe = spoilers || withoutCampaignNames(line) === line.replaceAll('’', "'")
  return isShort && isSafe ? line : null
}

/** Only these two have it in Orca, within the person's own plan. */
const suggests = (ai: AiEntry | undefined): boolean => ai?.id === 'claude' || ai?.id === 'chatgpt'

/** What the person may send next, for the empty field of the conversation on the screen. */
export function useSuggestedNext(chat: {
  sessionId: string
  ai: AiEntry | undefined
  suggestion: AgentSessionPromptSuggestion | null | undefined
  /** It goes on here, and is not there only to be read. */
  isOpen: boolean
  /** Something else has the field now: an answer on its way, a reply, a message that cannot leave. */
  isBusy: boolean
}): { text: string; onTaken: () => void } | undefined {
  const { sessionId, ai, suggestion, isOpen, isBusy } = chat
  const isOn = usePoe2Preferences((state) => state.suggestsNext)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const isVisible = useChatVisible()
  // Unknown keeps it on: the AI's own program also stops near the end of the plan.
  const isNearLimit = useAccountsState(
    ({ state }) => limitLevel(ai ? usedPercent(activeAccount(state, ai.id)) : null) === 'alert'
  )
  const isWanted = isOn && isOpen && isVisible && suggests(ai) && !isNearLimit
  useEffect(() => {
    if (!isWanted) {
      return
    }
    const tell = (wanted: string | null): void => {
      useNextPromptWanted.setState({ sessionId: wanted })
      // Its reading may go on for another part of the app, which would not say so by itself.
      localReader(sessionId).resync?.()
    }
    tell(sessionId)
    return () => tell(null)
  }, [isWanted, sessionId])

  const place = useChatPlace().id
  const character = useLive(({ state }) => state?.characters[0]?.id ?? null)
  const id = suggestion?.id ?? null
  useLayoutEffect(
    () => (id === null ? undefined : () => isPast(id)),
    [id, sessionId, place, character]
  )
  const isGone = useNextPrompt(({ past }) => id !== null && past.includes(id))
  const isAsking = useNextPrompt(({ questions }) => questions > 0)
  const hasItem = useItemHere() !== null
  const text =
    suggestion && isWanted && !isBusy && !isGone && !isAsking && !hasItem
      ? fitNextPrompt(suggestion.text, spoilers)
      : null
  const onTaken = useCallback(() => {
    if (text !== null) {
      tookSuggestion(text)
    }
  }, [text])
  return text === null ? undefined : { text, onTaken }
}
