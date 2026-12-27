import { useEffect, useMemo, useRef } from 'react'
import { ActivityPortalContainer } from '@/components/ui/activity-portal-container'
import { useAgent } from '../agent/use-agent'
import { aiById, type AiEntry } from '../ai/ai-registry'
import { BringTalk } from '../bring/BringTalk'
import { useBring } from '../bring/bring-state'
import { clearHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { AppNotices } from '../shell/AppNotices'
import { openTab } from '../shell/shell-place'
import { usePlugChat } from '../windows/shown-chat'
import { AccountConnect } from './AccountConnect'
import { ChatActionsContext, type ChatActions } from './chat-actions'
import { ChatHistory } from './ChatHistory'
import { ChatTop } from './ChatTop'
import { useChatSigns, useWatchReady } from './chat-signs'
import { Conversation } from './Conversation'
import { useNextFace } from './next-face'
import { useChatListPlace } from './use-chat-list-place'
import { useAccount } from './use-account'
import { useCompanionChat } from './use-companion-chat'
import { lastQuestionOf, useWatchedChat, type LastQuestion } from './use-follow-up'
import { useLaunchOptions } from './use-launch-options'
import { useReadingText } from './use-reading-text'
import { Welcome } from './Welcome'

type ChatPanelProps = { header: React.ReactNode; onChooseAi: () => void }

function AiConversation(props: ChatPanelProps & { ai: AiEntry }): React.JSX.Element {
  const { t } = useText()
  const { ai, onChooseAi } = props
  const chat = useCompanionChat(ai)
  usePlugChat({
    sessionId: chat.tab?.entityId ?? null,
    ended: chat.reading !== null,
    starting: chat.status === 'starting',
    question: chat.opening?.text ?? null
  })
  const usualFace = useAgent().face
  const nextFace = useNextFace((state) => state.face)
  const keptFace = usePoe2Preferences((state) => state.chatFaces[chat.tab?.entityId ?? ''])
  const face = (chat.tab ? keptFace : nextFace) ?? usualFace
  const list = useChatListPlace()
  const others = [...useChatSigns()].filter(([id]) => id !== chat.tab?.entityId)
  const news = others.some(([, sign]) => sign !== 'answering')
    ? 'news'
    : others.length > 0
      ? 'answering'
      : null
  const aiLater = usePoe2Preferences((state) => state.aiLater)
  const startNew = (): void => {
    clearHighlights()
    chat.startNew()
    list.closeOver()
  }
  const account = useAccount(ai)
  const { launchOptions } = useLaunchOptions(ai, account)
  const bringing = useBring((state) => state.open)
  const goOnFrom = (question: LastQuestion): void =>
    chat.followUp({ text: question.text, prints: [] }, launchOptions, question.hasPrints)
  const openId = chat.tab && !chat.reading ? chat.tab.entityId : null
  useWatchedChat(openId, goOnFrom)
  const act = useRef({ startNew, goOnFrom, chat })
  useEffect(() => {
    act.current = { startNew, goOnFrom, chat }
  })
  const text = useReadingText(chat.reading)
  const canGoOn = chat.reading?.why === 'earlier'
  const canSwitch = chat.reading?.kept !== undefined
  const actions = useMemo<ChatActions>(
    () => ({
      setUpAi: onChooseAi,
      startNew: () => act.current.startNew(),
      followUp: () => {
        const question = openId === null ? null : lastQuestionOf(openId)
        if (question) {
          act.current.goOnFrom(question)
        }
      },
      reading:
        text === null
          ? null
          : {
              text,
              switchBuild: canSwitch ? () => act.current.chat.switchBuild() : null,
              goOnHere: canGoOn ? () => act.current.chat.goOnHere() : null,
              goBack: () => act.current.chat.goBack?.()
            },
      face
    }),
    [onChooseAi, openId, text, canGoOn, canSwitch, face]
  )
  return (
    <ChatActionsContext value={actions}>
      {props.header}
      <div className="chat-body" data-list={list.shown ? list.place : undefined}>
        {list.shown ? <ChatHistory currentId={chat.tab?.entityId} onDone={list.closeOver} /> : null}
        <div className="chat-column">
          <ChatTop
            title={chat.tab?.customLabel ?? chat.tab?.label ?? t('newChat')}
            news={news}
            listShown={list.shown}
            onToggleList={list.toggle}
            onNew={chat.tab && !chat.opening ? startNew : undefined}
          />
          <AppNotices
            side="chat"
            isTalking={Boolean(chat.tab) || chat.opening !== null || bringing}
          />
          <div className="chat-stage">
            {chat.tab ? (
              <>
                <AccountConnect ai={ai} onChooseAi={onChooseAi} />
                <Conversation tab={chat.tab} onChooseAi={onChooseAi} />
              </>
            ) : null}
            {!chat.tab || chat.opening ? <Welcome ai={ai} chat={chat} /> : null}
            {bringing ? (
              <BringTalk
                hasAi={!account.blocked && !(aiLater && !(account.installed && account.signedIn))}
                onSee={() => openTab('build')}
                leaves
              />
            ) : null}
          </div>
        </div>
      </div>
    </ChatActionsContext>
  )
}

export function ChatPanel(props: ChatPanelProps): React.JSX.Element {
  const ai = aiById(usePoe2Preferences((state) => state.ai))
  useWatchReady()
  // Marks belong to one AI's answer, so they leave with it.
  useEffect(() => clearHighlights, [ai.id])
  // Keyed so each AI keeps its own conversation choice and launch state.
  return (
    // Menus open at the top of the page; the container gives them our colours there.
    <ActivityPortalContainer visible>
      <AiConversation key={ai.id} ai={ai} {...props} />
    </ActivityPortalContainer>
  )
}
