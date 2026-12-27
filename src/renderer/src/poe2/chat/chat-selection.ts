import { useEffect } from 'react'
import { create } from 'zustand'
import { hydrateNativeChatComposerDrafts } from '@/components/native-chat/drafts/native-chat-composer-draft-load'
import type { AiId } from '../ai/ai-registry'
import { pickAi } from '../preferences/preferences-store'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { currentPlace, useChatPlace, usePlaceKnown } from './chat-place'
import type { ChatSelection } from './current-chat'
import { newQuestion } from './new-question'

const MAIN: ChatSelection = { kind: 'main' }
/** The new conversation the person was beginning, kept beside its words: the window's own storage
 *  reaches the disk seconds later, too late for an app that falls. */
export const BEGINNING = 'poe2-new-chat-open'

/** What each AI shows instead of the build's own conversation, and the build it was asked in:
 *  another build brings its own. */
const useSelections = create<
  Readonly<Partial<Record<AiId, { selection: ChatSelection; at: string }>>>
>(() => ({}))

export function useChatSelection(ai: AiId): ChatSelection {
  const { id } = useChatPlace()
  const asked = useSelections((state) => state[ai])
  return asked?.at === id ? asked.selection : MAIN
}

/** The one on screen now, for who is not a component. */
export function chatSelection(ai: AiId): ChatSelection {
  const asked = useSelections.getState()[ai]
  return asked?.at === currentPlace().id ? asked.selection : MAIN
}

export function selectChat(ai: AiId, selection: ChatSelection, at = currentPlace().id): void {
  useSelections.setState({ [ai]: { selection, at } })
  const text =
    selection.kind === 'new' ? JSON.stringify({ ai, at, follows: selection.follows }) : ''
  updateNativeChatComposerDraft(BEGINNING, { text }, 'immediate')
}

function followsOfBeginning(ai: AiId): { follows?: string } | null {
  try {
    const saved = JSON.parse(readNativeChatComposerDraft(BEGINNING).text || 'null')
    return saved?.ai === ai && saved.at === currentPlace().id
      ? typeof saved.follows === 'string'
        ? { follows: saved.follows }
        : {}
      : null
  } catch {
    return null
  }
}

/** Closed while writing in a new conversation, the app opens there again: in the one there was, the
 *  words would look lost. */
export function useReturnToNewQuestion(ai: AiId): void {
  const isKnown = usePlaceKnown()
  useEffect(() => {
    if (!isKnown) {
      return
    }
    let gone = false
    void hydrateNativeChatComposerDrafts().then(() => {
      const beginning = followsOfBeginning(ai)
      if (!gone && beginning && !useSelections.getState()[ai] && newQuestion().trim()) {
        selectChat(ai, { kind: 'new', ...beginning })
      }
    })
    return () => {
      gone = true
    }
  }, [ai, isKnown])
}

export function openPastChat(ai: AiId, id: string): void {
  selectChat(ai, { kind: 'past', id })
  pickAi(ai)
}
