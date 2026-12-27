import { useMemo } from 'react'
import { useAppStore } from '@/store'
import type { StructuredAgentSessionTab } from '@/components/native-chat/pane/routing/native-chat-surface-slots'
import { isStructuredTab } from '../../../../shared/agent-session/view/structured-agent-session-tab'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import { AIS, type AiEntry } from '../ai/ai-registry'
import { useText } from '../i18n/use-text'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { COMPANION_WORKSPACE_ID } from './companion-workspace'

export type KeptChat = { tab: StructuredAgentSessionTab; ai: AiEntry; title: string }

const NO_TABS: readonly Tab[] = []

export function isChatWith(agent: AiEntry['agent']) {
  return (tab: Tab): tab is StructuredAgentSessionTab =>
    isStructuredTab(tab) && tab.agentSessionAgent === agent
}

/** The app's own questions about the past are nobody's conversation. */
export const withoutLearning = (
  tabs: readonly Tab[],
  learnChats: readonly string[]
): readonly Tab[] =>
  learnChats.length === 0 ? tabs : tabs.filter(({ entityId }) => !learnChats.includes(entityId))

export function useCompanionTabs(): readonly Tab[] {
  const tabs = useAppStore(
    (state) => state.unifiedTabsByWorktree[COMPANION_WORKSPACE_ID] ?? NO_TABS
  )
  const learnChats = usePoe2Preferences((state) => state.learnChats)
  return useMemo(() => withoutLearning(tabs, learnChats), [tabs, learnChats])
}

export function useKeptChats(): readonly KeptChat[] {
  const { t } = useText()
  const tabs = useCompanionTabs()
  return useMemo(
    () =>
      tabs
        .flatMap((tab) => {
          const ai = AIS.find((entry) => isChatWith(entry.agent)(tab))
          return ai && isChatWith(ai.agent)(tab)
            ? [{ tab, ai, title: tab.customLabel ?? (tab.label || t('newChat')) }]
            : []
        })
        .toSorted((a, b) => b.tab.createdAt - a.tab.createdAt),
    [tabs, t]
  )
}
