import { Suspense, useEffect, useMemo, useRef } from 'react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { RecoverableRenderErrorBoundary } from '@/components/error-boundaries/RecoverableRenderErrorBoundary'
import { NativeChatComposerEditorOwner } from '@/components/native-chat/composer/editor/native-chat-composer-editor-owner'
import { NativeChatHostOutageOwner } from '@/components/native-chat/host-access/native-chat-host-outage-owner'
import { NativeChatPaneLifetime } from '@/components/native-chat/pane/ownership/native-chat-pane-lifetime'
import { NativeChatViewTabContext } from '@/components/native-chat/pane/ownership/native-chat-view-memory'
import type { StructuredAgentSessionTab } from '@/components/native-chat/pane/routing/native-chat-surface-slots'
import { ActivityPortalContainer } from '@/components/ui/activity-portal-container'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { AccessCard, AccessRecord } from '../access/AccessCard'
import { CompanionComposer } from './CompanionComposer'
import { AnswerFailed } from './AnswerFailed'
import { CompanionSurface, type AnswerFailedProps } from './companion-surface'
import { AnswerLine } from './AnswerLine'
import { BuildOffer } from './BuildOffer'
import { AtlasOffer } from '../proposal/AtlasOffer'
import { SwapOffer } from '../swap/SwapOffer'
import { Thinking } from './Thinking'
import { openAnswerLink } from './open-answer-link'
import { clearHighlights } from '../highlight/highlight-store'
import { useText } from '../i18n/use-text'
import { afterFirstScreen } from '../shell/after-first-screen'
import { useChatVisible } from '../shell/use-chat-visible'

const loadChatView = () => import('@/components/native-chat/NativeChatView')
const NativeChatView = lazy(loadChatView)
// Ready before the first message, which then never waits for it, and bigger than the first screen.
afterFirstScreen(() => void loadChatView().catch(() => undefined))

/** Orca's chat in a normal box: its pane host takes its size from a tab panel this app never shows. */
export function Conversation(props: {
  tab: StructuredAgentSessionTab
  onChooseAi: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { tab, onChooseAi } = props
  // Through a ref, so a new callback never remounts the messages.
  const chooseAi = useRef(onChooseAi)
  useEffect(() => {
    chooseAi.current = onChooseAi
  }, [onChooseAi])
  const surface = useMemo(
    () => ({
      Composer: CompanionComposer,
      Thinking,
      AnswerLine,
      AccessCard,
      AccessRecord,
      BuildOffer,
      SwapOffer,
      AtlasOffer,
      AnswerFailed: (failed: Omit<AnswerFailedProps, 'onChooseAi'>) => (
        <AnswerFailed {...failed} onChooseAi={() => chooseAi.current()} />
      )
    }),
    []
  )
  // Told when it is hidden, the chat keeps the reader's place and stops measuring an empty box.
  const visible = useChatVisible()
  const owner = tab.executionHostId ?? LOCAL_EXECUTION_HOST_ID
  const target = useMemo(() => structuredAgentSessionTargetForHost(owner), [owner])
  // Its pieces go dark with it.
  useEffect(() => clearHighlights, [tab.id])
  const conversation = `${owner}:${tab.entityId}`
  const viewTab = useMemo(
    () => ({ tabId: tab.id, worktreeId: tab.worktreeId, conversation }),
    [tab.id, tab.worktreeId, conversation]
  )
  return (
    <div className="poe2-chat" onClickCapture={openAnswerLink} onAuxClickCapture={openAnswerLink}>
      <div
        className="poe2-native native-chat-appearance"
        data-structured-agent-session-overlay-tab-id={tab.id}
      >
        <RecoverableRenderErrorBoundary
          boundaryId="poe2.chat"
          surface="workspace-shell"
          resetKey={tab.id}
          title={t('crashed')}
          description={t('crashedHint')}
        >
          {target ? (
            <CompanionSurface value={surface}>
              <NativeChatViewTabContext value={viewTab}>
                <NativeChatPaneLifetime isVisible shown={visible} conversationKey={conversation}>
                  <NativeChatHostOutageOwner target={target}>
                    <NativeChatComposerEditorOwner>
                      <ActivityPortalContainer visible={visible}>
                        <Suspense>
                          <NativeChatView
                            mode="structured"
                            tabId={tab.id}
                            groupId={tab.groupId}
                            sessionId={tab.entityId}
                            agent={tab.agentSessionAgent}
                            isVisible={visible}
                            isFocusedGroup
                            target={target}
                          />
                        </Suspense>
                      </ActivityPortalContainer>
                    </NativeChatComposerEditorOwner>
                  </NativeChatHostOutageOwner>
                </NativeChatPaneLifetime>
              </NativeChatViewTabContext>
            </CompanionSurface>
          ) : null}
        </RecoverableRenderErrorBoundary>
      </div>
    </div>
  )
}
