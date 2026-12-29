import { useEffect, useRef } from 'react'
import { useNativeChatDraft } from '@/components/native-chat/drafts/use-native-chat-draft'
import { AccessPicker } from '../access/AccessPicker'
import { useAiAccess, useAiAccessRead } from '../access/ai-access-store'
import type { AiEntry } from '../ai/ai-registry'
import { useBring } from '../bring/bring-state'
import { bringWritten, takeAsking } from '../bring/bring-store'
import { handsBuildOver } from '../bring/build-in-text'
import { clearHighlights } from '../highlight/highlight-store'
import { useText, type TextKey } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { Icon } from '../shell/Icon'
import { AccountConnect } from './AccountConnect'
import { AccountPicker } from './accounts/AccountPicker'
import { useChatActions } from './chat-actions'
import { useTwoOthersAnswer } from './chat-signs'
import { ComposeField } from './compose/ComposeField'
import { ComposeNote } from './compose/ComposeNote'
import {
  bringAttached,
  handsFilesOver,
  readAttachedFiles,
  useAttachedFiles
} from './compose/attached-files'
import { MyAsks } from './compose/MyAsks'
import { OptionPickers } from './compose/OptionPickers'
import { readPrints, usePrints } from './compose/prints'
import { FaceChoice } from './FaceChoice'
import { Opening } from './Opening'
import { focusQuestion } from './focus-question'
import { addToNewQuestion, dropSentQuestion, useNewQuestionScope } from './new-question'
import { Starters } from './StarterQuestions'
import { TwinChats } from './TwinChats'
import { useAccount } from './use-account'
import type { CompanionChat } from './use-companion-chat'
import { useLaunchOptions } from './use-launch-options'

const CLOSED = { forgot: 'chatClosedForgot', spoilers: 'chatClosedSpoilers' } as const
const neverComposing = (): boolean => false
const NOTHING = 'poe2-nothing'

/** `gettingReady` leaves the place to the step by step: its button comes before a hello. */
function Greeting(props: {
  ai: AiEntry
  chat: CompanionChat
  gettingReady: boolean
}): React.JSX.Element | null {
  const { ai, chat, gettingReady } = props
  const { t } = useText()
  const hasCharacter = usePoe2Preferences((state) => state.character !== 'none')
  switch (chat.status) {
    case 'failed':
      return (
        <>
          <p className="loss">{t('chatFailed', { ai: ai.name })}</p>
          {chat.refused ? <p>{chat.refused}</p> : null}
          <p>{t(chat.refused ? 'chatRefusedHint' : 'chatFailedHint')}</p>
        </>
      )
    case 'unconfirmed':
      // This shows only while there is no conversation; one that still comes opens by itself.
      return (
        <>
          <p className="loss">{t('chatUnconfirmed', { ai: ai.name })}</p>
          <p>{t('chatUnconfirmedHint')}</p>
        </>
      )
    case 'folder-failed':
      return <p className="loss">{t('folderFailed')}</p>
    default:
      return gettingReady ? null : (
        <>
          <h2>{t('chatHelloTitle')}</h2>
          <p>
            {t(
              chat.closed
                ? CLOSED[chat.closed]
                : chat.twins.length > 0
                  ? 'chatTwins'
                  : hasCharacter
                    ? 'chatHello'
                    : 'chatHelloEmpty'
            )}
          </p>
        </>
      )
  }
}

/** The person left the AI for later: what is missing, that nothing else waits for it, and the way. */
function WithoutAi({ onChoose }: { onChoose: () => void }): React.JSX.Element {
  const { t } = useText()
  return (
    <div role="status">
      <h2>{t('noAiTitle')}</h2>
      <p>{t('chatIsOptional')}</p>
      <button type="button" className="primary" onClick={onChoose}>
        {t('noAiChoose')}
      </button>
    </div>
  )
}

/** Before the first message, and over the conversation until it shows that message. */
export function Welcome({ ai, chat }: { ai: AiEntry; chat: CompanionChat }): React.JSX.Element {
  const { t } = useText()
  const { setUpAi } = useChatActions()
  const scope = useNewQuestionScope()
  const { draft, setDraft } = useNativeChatDraft(scope, neverComposing)
  const input = useRef<HTMLTextAreaElement>(null)
  const { blocked, begun, installed, signedIn } = useAccount(ai)
  const aiLater = usePoe2Preferences((state) => state.aiLater)
  const withoutAi = aiLater && !(installed === true && signedIn)
  const isFull = useTwoOthersAnswer(null)
  const missing: TextKey | null = withoutAi
    ? 'waitAiChoice'
    : (blocked ?? (isFull ? 'waitTwoChats' : null))
  const gettingReady =
    (blocked !== null && blocked !== 'waitOnline') || (begun && !(installed === true && signedIn))
  const options = useLaunchOptions(ai, { installed, signedIn })
  const { opening, onOpened } = chat
  const usualMode = useAiAccessRead()?.newChatMode
  const mode = useAiAccess((state) => state.next) ?? usualMode ?? 'ask'
  // A build handed over is for the app to read, so it needs no AI.
  const files = useAttachedFiles(scope)
  const hasPrints = usePrints(scope).length > 0
  const isLink = files.length === 0 && !hasPrints && handsBuildOver(draft)
  const isBuild = isLink || handsFilesOver(scope, draft)
  const start = (text: string): void => {
    clearHighlights()
    chat.start(
      { text, prints: readPrints(scope), files: readAttachedFiles(scope) },
      options.launchOptions
    )
  }
  const send = (): void => {
    if (isBuild && !isLink) {
      void bringAttached(scope)
    } else if (isBuild) {
      setDraft('')
      bringWritten(draft)
    } else {
      start(draft.trim())
    }
  }
  // Already pressed for in the talk that brought the build. What cannot go yet waits in the field.
  const asking = useBring((state) => state.asking)
  const askNow = useRef((_text: string, _alone: boolean): void => {})
  useEffect(() => {
    askNow.current = (text, alone) => {
      if (alone && !missing) {
        clearHighlights()
        chat.start({ text, prints: [], files: [] }, options.launchOptions)
        return
      }
      addToNewQuestion(text)
      if (!missing && !draft.trim()) {
        start(text)
      }
    }
  })
  useEffect(() => {
    const { askedAlone } = useBring.getState()
    const text = asking === null || opening ? null : takeAsking()
    if (text !== null) {
      askNow.current(text, askedAlone)
    }
  }, [asking, opening])
  const shown = (): void => {
    // One that goes on by itself did not come from this field: what is written there stays.
    if (opening) {
      dropSentQuestion(scope, opening.text)
    }
    onOpened()
    focusQuestion()
  }
  const back = chat.goBack ? (
    <button type="button" className="back-to-last" onClick={chat.goBack}>
      <Icon name="undo" size={16} />
      <span>{t('backToCurrent')}</span>
    </button>
  ) : (
    <TwinChats ids={chat.twins} />
  )
  return (
    <div className="welcome-layer">
      {opening ? (
        <Opening message={opening} onShown={shown} />
      ) : withoutAi ? (
        <div className="welcome">
          <WithoutAi onChoose={setUpAi} />
        </div>
      ) : (
        <div className="welcome">
          <div role="status">
            {gettingReady ? null : <FaceChoice />}
            <Greeting ai={ai} chat={chat} gettingReady={gettingReady} />
          </div>
          {gettingReady ? null : back}
          <AccountConnect ai={ai} welcome onChooseAi={setUpAi} />
          {gettingReady ? back : null}
          {draft || gettingReady ? null : (
            <Starters
              onPick={(question) => {
                setDraft(question)
                input.current?.focus()
              }}
            />
          )}
        </div>
      )}
      {/* Its controls are Orca's, so it takes Orca's styles as the conversation does. */}
      <div className="poe2-native native-chat-appearance is-field">
        <ComposeField
          inputRef={input}
          scope={opening ? NOTHING : scope}
          ai={withoutAi ? undefined : ai}
          value={opening ? '' : draft}
          onChange={setDraft}
          onSend={send}
          canSend={!opening && (isBuild || !missing)}
          why={missing ? t(missing, { ai: ai.name }) : undefined}
          holding={opening !== null}
          asks={
            withoutAi ? undefined : (
              <MyAsks
                disabled={opening !== null}
                onAsk={(ask) => {
                  // With something written or missing, it waits in the field.
                  if (missing || draft.trim()) {
                    addToNewQuestion(ask)
                  } else {
                    start(ask)
                  }
                }}
              />
            )
          }
          note={<ComposeNote />}
          access={
            withoutAi || ai.account === 'free' ? undefined : (
              <AccessPicker mode={mode} onChange={(next) => useAiAccess.setState({ next })} />
            )
          }
          options={
            withoutAi ? undefined : (
              <OptionPickers
                ai={ai}
                surface={options.surface}
                snapshot={options.snapshot}
                search={options.models}
                isWorking={false}
                focusComposer={() => input.current?.focus()}
              />
            )
          }
          footer={withoutAi ? undefined : <AccountPicker ai={ai} />}
        />
      </div>
    </div>
  )
}
