import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { NativeChatComposerNotices } from '@/components/native-chat/composer/controls/NativeChatComposerNotices'
import {
  cancelNativeChatReplyTarget,
  readNativeChatReplyTarget,
  useNativeChatReplyTarget
} from '@/components/native-chat/composer/reply/native-chat-reply-target'
import { registerNativeChatComposerDestination } from '@/components/native-chat/composer/focus/native-chat-composer-destination'
import type { NativeChatComposerHandle } from '@/components/native-chat/composer/native-chat-composer-types'
import { NativeChatReplyStrip } from '@/components/native-chat/composer/reply/NativeChatReplyStrip'
import { subscribeToNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { useNativeChatDraft } from '@/components/native-chat/drafts/use-native-chat-draft'
import { AccessPicker, shownMode } from '../access/AccessPicker'
import { OutsideNotice } from '../access/OutsideNotice'
import { AIS } from '../ai/ai-registry'
import { RouteQuestion } from '../atlas/RouteQuestion'
import { useBring } from '../bring/bring-state'
import { bringWritten, takeAsking } from '../bring/bring-store'
import { handsBuildOver } from '../bring/build-in-text'
import { GameFilesRequest } from '../game-files/GameFilesRequest'
import { useText } from '../i18n/use-text'
import type { CompanionComposerProps } from './companion-surface'
import { NativeChatContextUsageRing } from '@/components/native-chat/usage/NativeChatContextUsageRing'
import { useNativeChatContextUsageSummary } from '@/components/native-chat/usage/use-native-chat-context-usage-summary'
import { AGENT_CHAT_PERMISSION_MODE_OPTION_ID } from '../../../../shared/agent-launch/permissions/agent-chat-permission-mode-option-id'
import { encodeStructuredAgentSessionOptionValue } from '../../../../shared/agent-session/options/selection/structured-agent-session-option-codec'
import type { SessionOptionsSurface } from '../../../../shared/native-chat/input/native-chat-session-options'
import { rememberAiOption } from '../preferences/preferences-store'
import type { AiAccessMode } from '../../../../shared/poe2/ai-access'
import { AccountPicker } from './accounts/AccountPicker'
import { useChatActions } from './chat-actions'
import { useTwoOthersAnswer } from './chat-signs'
import { ComposeField } from './compose/ComposeField'
import { ComposeNote } from './compose/ComposeNote'
import {
  bringAttached,
  filesInPaste,
  handsFilesOver,
  readAttachedFiles,
  setAttachedFiles,
  useAttachedFiles
} from './compose/attached-files'
import { giveFiles } from './compose/dropped-files'
import { MyAsks } from './compose/MyAsks'
import { NoteTaken } from './compose/NoteTaken'
import { OptionPickers } from './compose/OptionPickers'
import { readPrints, setPrints, takeReturnedPrints, usePrints } from './compose/prints'
import { isPast, useSuggestedNext } from './next-prompt'
import { noteFrom } from './notebook'
import { ReadingBox } from './ReadingBox'
import { sendPlainText } from './send-plain-text'
import { useShownChatId } from '../windows/shown-chat'
import { useAccount } from './use-account'
import { useTakingLong } from './use-taking-long'

/** A plain field keeps its own text while an accent or a word is being composed. */
const neverComposing = (): boolean => false

/** Our field inside Orca's conversation. It has no menu, so nothing typed in it is ever a command. */
export function CompanionComposer(props: CompanionComposerProps): React.JSX.Element {
  const { t } = useText()
  const { reading } = useChatActions()
  const { scopeKey, transport, isWorking, isStopping, onStop } = props
  const { draft, setDraft } = useNativeChatDraft(scopeKey, neverComposing)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const ai = AIS.find((entry) => entry.agent === props.agent)
  const free = ai?.account === 'free'
  const { blocked } = useAccount(ai ?? AIS[0]!)
  const missing = props.unavailableHint !== undefined || blocked === 'waitConnector'
  // The person can still write; whoever tries to send reads why it waits.
  const shownId = useShownChatId()
  const isFull = useTwoOthersAnswer(shownId) && !isWorking
  const held = missing || isFull || transport.sendBlockedReason !== undefined
  const takingLong = useTakingLong(isWorking === true, transport.sessionId)
  const aiName = ai?.name ?? t('ai')
  const prints = usePrints(scopeKey)
  const files = useAttachedFiles(scopeKey)
  useEffect(() => {
    takeReturnedPrints(scopeKey)
    return subscribeToNativeChatComposerDraft(scopeKey, () => takeReturnedPrints(scopeKey))
  }, [scopeKey])
  const contextUsage = useNativeChatContextUsageSummary(transport)
  const { optionsSurface } = transport
  // What is picked here is also how the next conversation with this AI begins.
  const surface = useMemo<SessionOptionsSurface>(
    () => ({
      ...optionsSurface,
      setOption: async (id, value) => {
        const encoded = encodeStructuredAgentSessionOptionValue(id, value)
        const result = await optionsSurface.setOption(id, value)
        const shown = result.snapshot.find((option) => option.id === id)?.kind.currentValue
        // How much the AI may do is each conversation's own, and what was refused is nobody's.
        if (
          ai &&
          encoded !== null &&
          id !== AGENT_CHAT_PERMISSION_MODE_OPTION_ID &&
          shown === value
        ) {
          rememberAiOption(ai.id, id, encoded)
        }
        return result
      }
    }),
    [ai, optionsSurface]
  )

  const mode = shownMode(
    transport.optionSnapshot.find(({ id }) => id === AGENT_CHAT_PERMISSION_MODE_OPTION_ID)?.kind
      .currentValue
  )
  const setMode = (next: AiAccessMode): void => {
    void optionsSurface.setOption(AGENT_CHAT_PERMISSION_MODE_OPTION_ID, next)
  }

  const reply = useNativeChatReplyTarget(scopeKey)
  const next = useSuggestedNext({
    sessionId: transport.sessionId,
    ai,
    suggestion: transport.promptSuggestion,
    isOpen: !reading,
    isBusy: isWorking === true || held || transport.sendOut === true || reply !== null
  })

  // A build handed over is for the app to read, so it does not wait for the AI.
  const isLink = files.length === 0 && prints.length === 0 && handsBuildOver(draft)
  const isBuild = isLink || handsFilesOver(scopeKey, draft)
  const conversationGoesOn = (): void => {
    if (transport.promptSuggestion) {
      isPast(transport.promptSuggestion.id)
    }
  }
  const send = (): void => {
    if (isBuild && !isLink) {
      void bringAttached(scopeKey)
      return
    }
    if (isBuild) {
      setDraft('')
      bringWritten(draft)
      return
    }
    conversationGoesOn()
    void sendPlainText({
      text: draft,
      scopeKey,
      aiName,
      transport,
      setDraft,
      prints,
      setPrints: (next) => setPrints(scopeKey, next(readPrints(scopeKey))),
      files,
      setFiles: (next) => setAttachedFiles(scopeKey, next(readAttachedFiles(scopeKey))),
      refused: t('sendRefused')
    }).then((isSent) => isSent && noteFrom(draft))
  }

  /** What a button asks. The person's own draft stays in the field. */
  const sendAsked = (text: string): Promise<boolean> => {
    conversationGoesOn()
    return sendPlainText({
      text,
      scopeKey,
      aiName,
      transport,
      setDraft: () => {},
      refused: t('sendRefused')
    })
  }
  /** One of the person's own phrases: it goes at once, or waits in the field. */
  const ask = (text: string): void => {
    if (held || transport.sendOut) {
      setDraft((previous) => (previous.trim() ? `${previous}\n\n${text}` : text))
      input.current?.focus()
    } else {
      void sendAsked(text)
    }
  }
  const goOnReading = (): void => void sendAsked(t('gameFilesGoOn'))
  const asking = useBring((state) => state.asking)
  const canAsk = !reading && !held && !isWorking && !transport.sendOut
  /** Written in the talk that brought the build, so a refusal leaves it in the field. */
  const askTyped = (text: string): Promise<boolean> =>
    sendPlainText({ text, scopeKey, aiName, transport, setDraft, refused: t('sendRefused') })
  const askNow = useRef(askTyped)
  useEffect(() => {
    askNow.current = askTyped
  })
  useEffect(() => {
    const text = asking !== null && canAsk ? takeAsking() : null
    if (text !== null) {
      void askNow.current(text)
    }
  }, [asking, canAsk])

  const handle = useMemo<NativeChatComposerHandle>(() => {
    const focus = (caretAtEnd = false): boolean => {
      const field = input.current
      if (!field || field.disabled) {
        return false
      }
      field.focus()
      if (caretAtEnd) {
        field.setSelectionRange(field.value.length, field.value.length)
      }
      return true
    }
    const insert = (text: string): boolean => {
      if (!focus()) {
        return false
      }
      // Goes through the browser, so the person's own undo still works.
      return document.execCommand('insertText', false, text)
    }
    return {
      focus: (options) => focus(options?.caretAtEnd),
      insertTypedText: insert,
      insertPastedText: insert,
      insertAgentReferences: () => false,
      acceptsText: () => input.current !== null && !input.current.disabled,
      appendText: (text) => {
        setDraft((previous) => (previous.trim() ? `${previous}\n\n${text}` : text))
        requestAnimationFrame(() => focus(true))
      },
      handlePasteEvent: (event) => {
        // A paste into the field itself is the browser's to do.
        if (document.activeElement === input.current) {
          return
        }
        const pasted = event.clipboardData ? filesInPaste(event.clipboardData) : []
        if (pasted.length > 0) {
          giveFiles(pasted)
          return
        }
        const text = event.clipboardData?.getData('text/plain')
        if (text) {
          insert(text)
        }
      },
      pasteFromClipboard: () => {
        void window.api.ui.readClipboardText().then((text) => {
          if (text) {
            insert(text)
          }
        })
      },
      contains: (node) => input.current?.contains(node) === true
    }
  }, [setDraft])
  useImperativeHandle(props.ref, () => handle, [handle])
  // Reply on a message looks for the box registered here.
  useLayoutEffect(
    () =>
      root.current
        ? registerNativeChatComposerDestination(root.current, { current: handle }, true, scopeKey)
        : undefined,
    [handle, scopeKey]
  )

  return (
    <div
      ref={root}
      data-native-chat-composer-scope={scopeKey}
      className="companion-composer"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || event.nativeEvent.isComposing) {
          return
        }
        if (readNativeChatReplyTarget(scopeKey)) {
          cancelNativeChatReplyTarget(scopeKey)
        } else if (isWorking) {
          onStop?.()
        }
      }}
    >
      <NativeChatComposerNotices notices={props.notices ?? []} />
      {takingLong ? (
        <p className="taking-long" role="status">
          {t(free ? 'takingLongFree' : 'takingLong')}
        </p>
      ) : null}
      <NoteTaken />
      {mode === 'full-access' && !reading ? (
        <OutsideNotice
          sessionId={transport.sessionId}
          draft={draft}
          hasFiles={files.length > 0}
          onAskAgain={() => setMode('ask')}
        />
      ) : null}
      {/* After the AI has said why; a message sent before it stops would be refused. */}
      {isWorking ? null : (
        <GameFilesRequest scopeKey={scopeKey} free={free} onAllowed={goOnReading} />
      )}
      {reading || held || isWorking ? null : (
        <RouteQuestion onAsk={(text) => void sendAsked(text)} />
      )}
      {/* Reply may have been pressed before the conversation ended; there is no field for it now. */}
      {reading ? null : (
        <NativeChatReplyStrip
          scopeKey={scopeKey}
          agent={props.agent}
          onDone={() => input.current?.focus()}
        />
      )}
      {reading ? (
        <ReadingBox
          reading={reading}
          stop={isWorking ? { run: isStopping ? undefined : onStop } : undefined}
        />
      ) : (
        <ComposeField
          inputRef={input}
          scope={scopeKey}
          ai={ai}
          acceptsPrints={transport.acceptsImages !== false}
          value={draft}
          onChange={setDraft}
          onSend={send}
          next={next}
          canSend={isBuild || (!transport.sendOut && !held)}
          why={
            held
              ? t(missing ? 'waitConnector' : (blocked ?? (isFull ? 'waitTwoChats' : 'waitAi')), {
                  ai: aiName
                })
              : undefined
          }
          stop={isWorking ? { run: isStopping ? undefined : onStop } : undefined}
          note={<ComposeNote />}
          asks={<MyAsks onAsk={ask} />}
          access={free ? undefined : <AccessPicker mode={mode} onChange={setMode} />}
          options={
            <>
              {ai ? (
                <OptionPickers
                  ai={ai}
                  surface={surface}
                  snapshot={transport.optionSnapshot}
                  sessionId={transport.sessionId}
                  isWorking={isWorking === true}
                  focusComposer={() => input.current?.focus()}
                />
              ) : null}
              {contextUsage ? <NativeChatContextUsageRing usage={contextUsage} /> : null}
            </>
          }
          footer={
            ai ? (
              <AccountPicker
                ai={ai}
                sessionId={transport.sessionId}
                talking
                answering={isWorking === true}
              />
            ) : null
          }
        />
      )}
    </div>
  )
}
