import { create } from 'zustand'
import type { KeyTestResult, SaveKeyResult } from '../../../../shared/poe2/api-keys/api-keys'
import { keyModels, modelsOfKey } from '../../../../shared/poe2/api-keys/key-models'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'
import type { SessionOptionSelectChoice } from '../../../../shared/native-chat/input/native-chat-session-options'
import type { AiEntry } from '../ai/ai-registry'
import { lookForModels, modelListKey, useModelLists } from '../chat/model-lists'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { readApiKeys } from './api-keys-store'

export type KeyRun =
  | { is: 'rest' }
  | { is: 'saving' | 'reading' | 'noList' }
  | { is: 'testing'; model: string }
  | { is: 'refused'; reason: Extract<SaveKeyResult, { ok: false }>['reason'] }
  | { is: 'tested'; result: KeyTestResult; model: string }

const REST: KeyRun = { is: 'rest' }

/** Shared, so the first run and the settings show one test. */
const useRuns = create<Partial<Record<KeyProviderId, KeyRun>>>(() => ({}))
export const useKeyRun = (provider: KeyProviderId): KeyRun =>
  useRuns((all) => all[provider]) ?? REST
const note = (provider: KeyProviderId, run: KeyRun): void => useRuns.setState({ [provider]: run })
export const forgetRun = (provider: KeyProviderId): void => note(provider, REST)

export function choicesIn(ai: AiEntry, provider: KeyProviderId): SessionOptionSelectChoice[] {
  const answer = useModelLists.getState()[modelListKey(ai, provider)]?.answer
  return answer && 'models' in answer
    ? modelsOfKey(
        provider,
        answer.models.map(({ id, label }) => ({ value: id, label }))
      )
    : []
}

/** Lists what the key opens and sends one smallest question. Never begins by itself. */
export async function testKept(ai: AiEntry, provider: KeyProviderId): Promise<void> {
  note(provider, { is: 'reading' })
  await lookForModels(ai, provider, true)
  const choices = choicesIn(ai, provider)
  const picked = usePoe2Preferences.getState().aiOptions[ai.id]?.model
  const { short, suggested } = keyModels(provider, choices, picked)
  const model =
    short.find(({ value }) => value === picked) ??
    short.find(({ value }) => value === suggested) ??
    short[0]
  if (!model) {
    note(provider, { is: 'noList' })
    return
  }
  note(provider, { is: 'testing', model: model.label })
  const result = await window.api.poe2ApiKeys.test(model.value).catch((): KeyTestResult => 'failed')
  note(provider, { is: 'tested', result, model: model.label })
}

/** Keeps the key and tests it, in one click. True once it is kept, so the field forgets it. */
export async function keepAndTest(
  ai: AiEntry,
  provider: KeyProviderId,
  key: string
): Promise<boolean> {
  note(provider, { is: 'saving' })
  const saved = await window.api.poe2ApiKeys
    .save(provider, key)
    .catch((): SaveKeyResult => ({ ok: false, reason: 'failed' }))
  if (!saved.ok) {
    note(provider, { is: 'refused', reason: saved.reason })
    return false
  }
  await readApiKeys()
  void testKept(ai, provider)
  return true
}

export async function putInUse(ai: AiEntry, provider: KeyProviderId): Promise<void> {
  await window.api.poe2ApiKeys.use(provider)
  await readApiKeys()
  // The list of before was of another key.
  void lookForModels(ai, provider, true)
}

export async function eraseKept(provider: KeyProviderId): Promise<void> {
  await window.api.poe2ApiKeys.erase(provider)
  forgetRun(provider)
  await readApiKeys()
}
