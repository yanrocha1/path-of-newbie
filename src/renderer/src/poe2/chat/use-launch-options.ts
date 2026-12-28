import { useCallback, useEffect, useMemo } from 'react'
import { useAppStore } from '@/store'
import { firstFrameOptionState } from '@/components/native-chat/session/options/structured/structured-agent-session-option-first-frame'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { structuredAgentSessionSeedCatalog } from '../../../../shared/agent-session/options/model-catalog/structured-agent-session-seed-catalog'
import { encodeStructuredAgentSessionOptionValue } from '../../../../shared/agent-session/options/selection/structured-agent-session-option-codec'
import {
  applyStructuredAgentSessionModelCatalog,
  settleStructuredAgentSessionBuiltinCatalog
} from '../../../../shared/agent-session/options/structured-agent-session-options'
import {
  structuredAgentSessionOptionView,
  structuredAgentSessionShownSnapshot
} from '../../../../shared/agent-session/options/view/structured-agent-session-option-view'
import { claudeDefaultModelEffort } from '../../../../shared/poe2/claude-family-row'
import { keyModelToUse } from '../../../../shared/poe2/api-keys/key-models'
import { providerOfModel } from '../../../../shared/poe2/api-keys/providers'
import { freeModelToUse } from '../../../../shared/poe2/free-models'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { structuredLaunchSeedOptions } from '../../../../shared/native-chat/input/session-options/native-chat-session-option-defaults'
import type {
  SessionOptionDescriptor,
  SessionOptionsSurface
} from '../../../../shared/native-chat/input/native-chat-session-options'
import { useAnswersTo } from '../accounts/accounts-store'
import type { AiEntry } from '../ai/ai-registry'
import {
  rememberAiOption,
  usePoe2Preferences,
  type AiOptions
} from '../preferences/preferences-store'
import { lookForModels, modelListKey, useModelLists } from './model-lists'

const NO_PICKS: AiOptions = {}
const target = structuredAgentSessionTargetForHost(LOCAL_EXECUTION_HOST_ID)

/** Picks the account no longer offers would refuse the launch, so they stay out of it. The effort
 *  goes as it is shown, which is the level that runs. */
export function offeredPicks(
  picks: AiOptions,
  snapshot: readonly SessionOptionDescriptor[]
): AiOptions {
  const effort = snapshot.find((option) => option.id === 'effort')?.kind
  const shown =
    picks.effort !== undefined && effort?.type === 'select' && effort.currentValue !== undefined
      ? { ...picks, effort: effort.currentValue }
      : picks
  return Object.fromEntries(
    Object.entries(shown).filter(([id, value]) => {
      const kind = snapshot.find((option) => option.id === id)?.kind
      return kind?.type === 'select'
        ? kind.choices.some((choice) => choice.value === value)
        : kind !== undefined
    })
  )
}

/** The free AI always begins with a free model said by name: its own choice may be any of them. */
export function withFreeModel(
  picks: AiOptions,
  snapshot: readonly SessionOptionDescriptor[]
): AiOptions {
  const kind = snapshot.find((option) => option.id === 'model')?.kind
  const { model: picked, ...others } = picks
  const model = kind?.type === 'select' ? freeModelToUse(kind.choices, picked) : picked
  return model === undefined ? others : { ...others, model }
}

/** With a key of one's own, the model the person picked or none: never another that costs money. */
export function withKeyModel(
  picks: AiOptions,
  snapshot: readonly SessionOptionDescriptor[]
): AiOptions {
  const kind = snapshot.find((option) => option.id === 'model')?.kind
  const { model: picked, ...others } = picks
  const model =
    kind?.type === 'select' && kind.choices.length > 0
      ? keyModelToUse(providerOfModel(picked), kind.choices, picked)
      : picked
  return model === undefined ? others : { ...others, model }
}

/** How the search for the models goes, for while there is none to show. */
export type ModelSearch = { isLooking: boolean; lookAgain: () => void }

/** Model and effort before the conversation exists: what the account offers and what was picked. */
export function useLaunchOptions(
  ai: AiEntry,
  { installed, signedIn }: { installed: boolean | null; signedIn: boolean }
): {
  surface: SessionOptionsSurface
  snapshot: SessionOptionDescriptor[]
  launchOptions: AiOptions
  models: ModelSearch | null
} {
  const { agent } = ai
  const saved = usePoe2Preferences((state) => state.aiOptions[ai.id]) ?? NO_PICKS
  const settings = useAppStore((state) => state.settings)
  const launchSeed = useMemo(() => structuredLaunchSeedOptions(settings, agent), [agent, settings])
  const seedsModel = launchSeed?.model !== undefined
  const seed = useMemo(
    () => (target ? firstFrameOptionState(agent, target, { newLaunch: true, seedsModel }) : null),
    [agent, seedsModel]
  )
  const who = useAnswersTo(ai)
  // A key's models are looked for before one is picked, which is what ends its connecting.
  const isReady = installed === true && (signedIn || ai.account === 'key') && who !== null
  const list = useModelLists((lists) => (who === null ? undefined : lists[modelListKey(ai, who)]))
  // Asked again when the program or the account arrives, and when the person opens the models.
  const look = useCallback(
    (isAsked?: boolean) => {
      if (isReady) {
        void lookForModels(ai, who, isAsked)
      }
    },
    [ai, isReady, who]
  )
  useEffect(() => look(), [look])
  const answer = isReady ? (list?.answer ?? null) : null
  const isLooking = isReady && (list?.state ?? 'looking') === 'looking'
  const state = useMemo(() => {
    // Claude's list may never come, so its reserve serves meanwhile. Another AI's is waited for: its
    // reserve may name a model this account lacks.
    const servesReserve = agent === 'claude'
    if (!seed || (!answer && (servesReserve ? installed === false : !installed || isLooking))) {
      return seed
    }
    return answer
      ? applyStructuredAgentSessionModelCatalog(
          seed,
          structuredAgentSessionSeedCatalog(agent),
          answer,
          { newLaunch: true }
        )
      : settleStructuredAgentSessionBuiltinCatalog(seed, false)
  }, [agent, answer, installed, isLooking, seed])
  const withModel =
    ai.account === 'free' ? withFreeModel : ai.account === 'key' ? withKeyModel : null
  const picks = useMemo(
    () =>
      withModel && state
        ? withModel(
            saved,
            structuredAgentSessionShownSnapshot(
              structuredAgentSessionOptionView(state, launchSeed, NO_PICKS)
            )
          )
        : saved,
    [launchSeed, saved, state, withModel]
  )
  const snapshot = useMemo(() => {
    if (!state) {
      return []
    }
    const shown = structuredAgentSessionShownSnapshot(
      structuredAgentSessionOptionView(state, launchSeed, picks)
    )
    const usual =
      agent === 'claude' && picks.model === undefined && launchSeed?.model === undefined
        ? claudeDefaultModelEffort(state.catalog, state.catalogSource, picks.effort)
        : null
    return usual && !shown.some((option) => option.id === 'effort' && option.settable)
      ? [...shown.filter((option) => option.id !== 'effort'), usual]
      : shown
  }, [agent, launchSeed, picks, state])
  const surface = useMemo<SessionOptionsSurface>(
    () => ({
      getSnapshot: () => snapshot,
      demandModelCatalog: () => look(),
      setOption: async (id, value) => {
        const encoded = encodeStructuredAgentSessionOptionValue(id, value)
        if (encoded !== null && snapshot.some((option) => option.id === id && option.settable)) {
          rememberAiOption(ai.id, id, encoded)
        }
        return { snapshot }
      },
      invokeAction: async () => ({ snapshot }),
      subscribe: () => () => {}
    }),
    [ai.id, look, snapshot]
  )
  const models = isReady ? { isLooking, lookAgain: () => look(true) } : null
  return { surface, snapshot, launchOptions: offeredPicks(picks, snapshot), models }
}
