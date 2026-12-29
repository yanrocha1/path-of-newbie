import { useCallback, useEffect, useRef, useState } from 'react'
import { beginStructuredAgentLaunchSettlement } from '@/lib/agent-session/launch/continuation/structured-agent-launch-settlement'
import type { StructuredAgentSessionTab } from '@/components/native-chat/pane/routing/native-chat-surface-slots'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { takeNextMode, useAiAccess } from '../access/ai-access-store'
import type { AiEntry } from '../ai/ai-registry'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { companionChoicesKey, whyChatEnded } from '../../../../shared/poe2/companion-choices'
import { rememberChat, usePoe2Preferences, type AiOptions } from '../preferences/preferences-store'
import { programRefused } from './use-account'
import { whyProgramRefused } from './program-refused'
import { whyRuleRefused } from './rule-refused'
import { readyToLaunch } from './ready-to-launch'
import { COMPANION_WORKSPACE_ID } from './companion-workspace'
import { isChatWith, useCompanionTabs } from './kept-chats'
import { companionTabs, currentChat, type Reading } from './current-chat'
import { withMain } from './chat-builds'
import {
  chatOwner,
  currentPlace,
  makeMain,
  placeKnown,
  restoreMain,
  settleChat,
  useChatPlace,
  usePlaceKnown
} from './chat-place'
import {
  addToNewQuestion,
  draftToChat,
  draftToNewQuestion,
  dropSentQuestion,
  newQuestion,
  newQuestionScope,
  returnUnsent,
  takeDraftAlong,
  useNewQuestionGoesAlong,
  useNewQuestionScope,
  WITHOUT_BUILD
} from './new-question'
import {
  chatSelection,
  selectChat,
  useChatSelection,
  useReturnToNewQuestion
} from './chat-selection'
import { switchToBuild } from '../build/current-build'
import { useKeptBuilds } from '../build/kept-builds'
import { useCharacterLine } from './character-line'
import { withFiles, wordsAlone } from './compose/attached-files'
import { noteFrom } from './notebook'
import { useNextFace } from './next-face'
import { conversationBegins, conversationExists } from '../windows/birth'
import type { OpeningMessage } from './Opening'

export type CompanionChat = {
  tab: StructuredAgentSessionTab | null
  status: 'idle' | 'starting' | 'failed' | 'unconfirmed' | 'folder-failed'
  /** The rule of the app that refused the first message; null when it failed for another reason. */
  refused: string | null
  /** Why the build's own conversation could not go on; null while it can, or before there is one. */
  closed: 'forgot' | 'spoilers' | null
  /** Why the one on the screen is there to read; null for the one that goes on. */
  reading: Reading | null
  /** The builds whose conversation may be the one, while only the person can say. */
  twins: readonly string[]
  /** The first message on its way to a conversation that does not show it yet. */
  opening: OpeningMessage | null
  onOpened: () => void
  start: (message: OpeningMessage, launchOptions: AiOptions) => void
  startNew: () => void
  /** Asks again in a new conversation that begins with a summary of this one. */
  followUp: (question: OpeningMessage, launchOptions: AiOptions, hadPrints: boolean) => void
  /** The one being read becomes the build's own. */
  goOnHere: () => void
  /** Puts the build of the one being read on the screens, and stays with that conversation. */
  switchBuild: () => void
  /** To the build's own; null when it is on the screen or there is none. */
  goBack: (() => void) | null
}

/** What each build has of a first message on its way, by where its words are kept. */
type Launch = Pick<CompanionChat, 'status' | 'opening' | 'refused'>
const NO_LAUNCH: Launch = { status: 'idle', opening: null, refused: null }

const isOpen = (id: string): boolean => companionTabs().some(({ entityId }) => entityId === id)

export function useCompanionChat(ai: AiEntry): CompanionChat {
  const tabs = useCompanionTabs()
  const selection = useChatSelection(ai.id)
  useReturnToNewQuestion(ai.id)
  const characterLine = useCharacterLine()
  const scope = useNewQuestionScope()
  const [launches, setLaunches] = useState<Readonly<Record<string, Launch>>>({})
  const { status, opening, refused } = launches[scope] ?? NO_LAUNCH
  const put = useCallback(
    (at: string, change: Partial<Launch>): void =>
      setLaunches((all) => ({ ...all, [at]: { ...(all[at] ?? NO_LAUNCH), ...change } })),
    []
  )
  const onOpened = useCallback(() => {
    put(scope, { opening: null })
    // Only now: until here the opening message shows the face that was picked.
    useNextFace.setState({ face: null })
  }, [put, scope])

  const chats = tabs.filter(isChatWith(ai.agent))
  const known = usePoe2Preferences()
  const place = useChatPlace()
  const kept = useKeptBuilds((state) => state.kept)
  const shown = currentChat(chats, { ai: ai.id, selection, place: place.id, kept }, known)
  const { chat: tab, reading } = shown
  const closed = shown.closed?.chat.entityId
  const mainId = tab && !reading ? tab.entityId : undefined
  useNewQuestionGoesAlong(!tab && !opening && !launches[WITHOUT_BUILD]?.opening)

  useEffect(() => {
    if (closed !== undefined) {
      draftToNewQuestion(closed)
    }
  }, [closed])
  const character = known.character === 'build' ? known.build : ''
  const isPlaceKnown = usePlaceKnown()
  useEffect(() => {
    if (mainId !== undefined && isPlaceKnown) {
      settleChat(ai.id, mainId)
    }
  }, [ai.id, mainId, character, isPlaceKnown])

  if (opening && !tab && (status === 'failed' || status === 'unconfirmed')) {
    // No conversation shows it: the notice says why, and the words are still in the field.
    put(scope, { opening: null })
  }

  const launching = useRef(new Set<string>())

  /** The one with another AI, when this build has none with this one yet. */
  const lastWithOther = (): string | null => {
    const latest = known.chatBuilds.builds[place.id]?.latest
    return latest !== undefined &&
      !closed &&
      tabs.some(({ entityId }) => entityId === latest) &&
      whyChatEnded(known.chats[latest], known) === null
      ? latest
      : null
  }

  const launch = async (
    message: OpeningMessage,
    launchOptions: AiOptions,
    follows: string | null,
    /** The one it goes on from without the person seeing what access the new one gets. */
    goesOnFrom?: string
  ): Promise<void> => {
    // A second Enter lands before the disabled button renders.
    let at = newQuestionScope()
    if (launching.current.has(at)) {
      return
    }
    launching.current.add(at)
    conversationBegins()
    put(at, { status: 'starting', opening: message, refused: null })
    const follow = (): void => {
      const now = newQuestionScope()
      if (now === at || !launching.current.has(at)) {
        return
      }
      put(at, NO_LAUNCH)
      put(now, { status: 'starting', opening: message })
      launching.current.delete(at)
      launching.current.add(now)
      at = now
    }
    void placeKnown().then(follow)
    let shownByChat = false
    try {
      const ready = await readyToLaunch(ai, message.text, goesOnFrom)
      if (typeof ready === 'string') {
        put(at, {
          status: ready === 'not-installed' || ready === 'other-build' ? 'idle' : ready
        })
        return
      }
      const mode = takeNextMode(ready.atMost)
      const startedAs = companionChoicesKey(usePoe2Preferences.getState())
      const handle = beginStructuredAgentLaunchSettlement(
        COMPANION_WORKSPACE_ID,
        ai.agent,
        {
          requestId: createNonSecureContextUuid(),
          prompt: withFiles(message.text, message.files ?? []),
          promptAttachments: message.prints.map(({ path }) => ({ path, previewUri: path })),
          launchOptions: { ...launchOptions, [AGENT_CHAT_PERMISSION_MODE_OPTION_ID]: mode },
          executionHostId: LOCAL_EXECUTION_HOST_ID
        },
        {}
      )
      const face = useNextFace.getState().face ?? usePoe2Preferences.getState().agentFace
      const { chatBuilds } = usePoe2Preferences.getState()
      const mine = { id: currentPlace().id, ai: ai.id, sessionId: handle.sessionId }
      const owner = chatOwner()
      rememberChat(handle.sessionId, {
        choicesKey: startedAs,
        character: characterLine,
        face,
        follows,
        chatBuilds: withMain(chatBuilds, owner, mine)
      })
      noteFrom(wordsAlone(message.text))
      const askedIn = newQuestionScope()
      follow()
      conversationExists(handle.sessionId)
      selectChat(ai.id, { kind: 'main' })
      if (follows !== null && follows === mainId) {
        takeDraftAlong(follows, handle.sessionId)
      }
      if (follows === null && newQuestion(askedIn).trim() !== message.text) {
        // A button of the Atlas asked this: the person's own words follow them to the new field.
        draftToChat(handle.sessionId, askedIn)
      }
      shownByChat = true
      const outcome = await handle.settlement
      if (outcome.kind === 'failed') {
        // The words go back to the field, and what was picked beside them too.
        useAiAccess.setState({ next: mode })
      }
      if (outcome.kind === 'structured' && mainId === undefined) {
        // As it arrives, and not once the screen shows it: the app may close, or another build come.
        void outcome.promptDeliveryResult?.then(
          ({ delivered }) => delivered && dropSentQuestion(askedIn, message.text)
        )
      }
      if (outcome.kind === 'failed' && !isOpen(handle.sessionId)) {
        // The one there was is still the build's own; every word goes back to its field. Another
        // build may be on the screen by now, and gets none of it.
        const before = chatBuilds.builds[mine.id]?.main[ai.id]
        if (before !== undefined) {
          restoreMain(owner, { ...mine, sessionId: before })
          if (currentPlace().id === mine.id || chatSelection(ai.id).kind === 'main') {
            const again = { kind: 'new', ...(follows === null ? {} : { follows }) } as const
            selectChat(ai.id, again, mine.id)
          }
        }
        returnUnsent(handle.sessionId, message, askedIn, follows !== null)
      }
      const byProgram = outcome.kind === 'failed' ? whyProgramRefused(outcome.error) : null
      if (byProgram) {
        // Its own notice says what to do, and what they wrote stays in the field.
        programRefused(ai, byProgram)
        put(at, NO_LAUNCH)
        return
      }
      put(at, {
        refused: outcome.kind === 'failed' ? whyRuleRefused(outcome.error) : null,
        status:
          outcome.kind === 'visibility-unknown'
            ? 'unconfirmed'
            : outcome.kind === 'failed' || outcome.kind === 'terminal'
              ? 'failed'
              : 'idle'
      })
    } catch (error) {
      console.error('[poe2] conversation launch failed', error)
      put(at, { status: 'failed' })
    } finally {
      launching.current.delete(at)
      // In front of another build nobody waits for it: its conversation is there when they come back.
      if (!shownByChat || newQuestionScope() !== at) {
        put(at, { opening: null })
      }
    }
  }

  return {
    // A chat that opened reports its own failure and keeps the message.
    tab,
    status,
    refused,
    closed: shown.closed?.why ?? null,
    reading,
    twins: place.twins,
    opening,
    onOpened,
    start: (message, launchOptions) =>
      void launch(
        message,
        launchOptions,
        selection.kind === 'new' ? (selection.follows ?? null) : lastWithOther()
      ),
    startNew: () => {
      selectChat(ai.id, { kind: 'new' })
      put(scope, { status: 'idle' })
    },
    followUp: (question, launchOptions, hadPrints) => {
      if (mainId === undefined) {
        return
      }
      if (hadPrints) {
        // The pictures stay with the old one; the person says whether the words are enough.
        addToNewQuestion(question.text)
        selectChat(ai.id, { kind: 'new', follows: mainId })
      } else {
        void launch(question, launchOptions, mainId, mainId)
      }
    },
    goOnHere: () => {
      if (tab) {
        makeMain(ai.id, tab.entityId)
      }
    },
    switchBuild: () => {
      if (tab && reading?.kept) {
        void switchToBuild(reading.kept).then((isDone) => {
          if (isDone) {
            selectChat(ai.id, { kind: 'past', id: tab.entityId })
          }
        })
      }
    },
    goBack:
      reading || (selection.kind === 'new' && shown.main && !shown.closed)
        ? () => selectChat(ai.id, { kind: 'main' })
        : null
  }
}
