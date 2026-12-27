import { whyChatEnded } from '../../../../shared/poe2/companion-choices'
import type { AiId } from '../ai/ai-registry'
import { useAppStore } from '@/store'
import type { Poe2KeptBuild } from '../../../../shared/poe2/build'
import { useKeptBuilds } from '../build/kept-builds'
import { usePoe2Preferences, type Poe2Preferences } from '../preferences/preferences-store'
import { mainChat, otherBuildOf } from './chat-builds'
import { currentPlace } from './chat-place'
import { withoutLearning } from './kept-chats'
import { COMPANION_WORKSPACE_ID } from './companion-workspace'

export type ChatSelection =
  /** The build's own conversation. */
  | { kind: 'main' }
  /** Begins again; the one there was stays in the history. From zero, unless it follows one. */
  | { kind: 'new'; follows?: string }
  /** Picked from the history, to read it again. */
  | { kind: 'past'; id: string }

/** Why a conversation on the screen is only there to read, for now or for good. */
export type Reading = {
  /** One `earlier` can become the build's own again; one of another build goes on when that build is
   *  the one on the screen. */
  readonly why: 'forgot' | 'spoilers' | 'other-build' | 'earlier'
  /** The other build it is of. */
  readonly label?: string
  /** That build's id, while the person still has it. */
  readonly kept?: string
}

export type ShownChat<T> = {
  chat: T | null
  /** The build's own conversation that could not go on, and why. */
  closed: { chat: T; why: 'forgot' | 'spoilers' } | null
  reading: Reading | null
  /** The build's own, also while another or none is on the screen. */
  main: T | null
}

type Known = Pick<
  Poe2Preferences,
  'character' | 'build' | 'spoilers' | 'forgets' | 'chats' | 'chatBuilds'
>

/** The conversation to show for this build and AI. */
export function currentChat<T extends { entityId: string }>(
  tabs: readonly T[],
  {
    ai,
    selection,
    place,
    kept = []
  }: { ai: AiId; selection: ChatSelection; place: string; kept?: readonly Poe2KeptBuild[] },
  known: Known
): ShownChat<T> {
  const main = mainChat(known, place, ai, tabs)
  const past =
    selection.kind === 'past' ? tabs.find(({ entityId }) => entityId === selection.id) : null
  const ended = (chat: T) => whyChatEnded(known.chats[chat.entityId], known)
  if (past && (past !== main || ended(past))) {
    const why = ended(past)
    const other = otherBuildOf(known.chatBuilds, { id: place, kept }, past.entityId)
    return {
      chat: past,
      main,
      closed: null,
      reading: {
        // One without a build can become this one's.
        why: why ?? (other ? 'other-build' : 'earlier'),
        ...(other ? { label: other.label } : {}),
        ...(other?.kept ? { kept: other.kept } : {})
      }
    }
  }
  if (selection.kind === 'new' || !main) {
    return { chat: null, main, closed: null, reading: null }
  }
  const why = ended(main)
  return why
    ? { chat: null, main, closed: { chat: main, why }, reading: null }
    : { chat: main, main, closed: null, reading: null }
}

/** The conversation with this AI that is on the screen, for who is not a component. */
export function chatOnScreen<T extends { entityId: string }>(
  tabs: readonly T[],
  ai: AiId,
  selection: ChatSelection
): T | null {
  return currentChat(
    tabs,
    { ai, selection, place: currentPlace().id, kept: useKeptBuilds.getState().kept },
    usePoe2Preferences.getState()
  ).chat
}

export const companionTabs = () =>
  withoutLearning(
    useAppStore.getState().unifiedTabsByWorktree[COMPANION_WORKSPACE_ID] ?? [],
    usePoe2Preferences.getState().learnChats
  )
