// Everything here is made up: no key, model name or price below is a real one.
import type { AgentSessionModelCatalogResult } from '../../../../shared/agent-session/agent-session-wire'
import type { ApiKeysState, KeyTestResult } from '../../../../shared/poe2/api-keys/api-keys'
import type { KeyProviderId } from '../../../../shared/poe2/api-keys/providers'
import type { MainAnswers } from '../playing/pretend-main.fixture-data'

const MODELS: Record<KeyProviderId, readonly (readonly [string, string])[]> = {
  deepseek: [
    ['deepseek/deepseek-v0-flash', 'DeepSeek/Modelo Rápido (inventado)'],
    ['deepseek/deepseek-v0-pro', 'DeepSeek/Modelo Forte (inventado)']
  ],
  google: [
    ['google/gemini-0.0-flash', 'Google/Modelo Rápido (inventado)'],
    ['google/gemini-0.0-pro', 'Google/Modelo Forte (inventado)']
  ],
  openrouter: [
    ['openrouter/deepseek/deepseek-v0', 'OpenRouter/Modelo A (inventado)'],
    ['openrouter/google/gemini-0.0-flash', 'OpenRouter/Modelo B (inventado)'],
    ['openrouter/openai/gpt-0-mini', 'OpenRouter/Modelo C (inventado)'],
    ['openrouter/exemplo/brejo-1', 'OpenRouter/Brejo Pequeno (inventado)'],
    ['openrouter/exemplo/brejo-2', 'OpenRouter/Brejo Grande (inventado)']
  ]
}

const listOf = (provider: KeyProviderId): AgentSessionModelCatalogResult => ({
  origin: 'probe',
  fetchedAt: 1,
  models: MODELS[provider].map(([id, label]) => ({ id, label, isDefault: false, efforts: [] }))
})

/** Main's side of the keys, with a test that always ends in `result`. */
export function pretendApiKeys(from: {
  state: ApiKeysState
  result: KeyTestResult
}): Pick<MainAnswers, 'poe2ApiKeys'> {
  let { state } = from
  Object.assign(window.api.runtime, {
    call: async ({ method }: { method: string }) =>
      method === 'agentSession.modelCatalog' && state.active
        ? { ok: true, id: '1', result: listOf(state.active), _meta: { runtimeId: 'here' } }
        : {
            ok: false,
            id: '1',
            error: { code: 'pretend', message: 'not here' },
            _meta: { runtimeId: 'here' }
          }
  })
  return {
    poe2ApiKeys: {
      getState: async () => state,
      save: async (provider, key) => {
        const others = state.keys.filter((each) => each.provider !== provider)
        state = {
          ...state,
          active: provider,
          keys: [...others, { provider, lastFour: key.slice(-4) }]
        }
        return { ok: true }
      },
      use: async (provider) => {
        state = { ...state, active: provider }
      },
      test: async () => from.result,
      spend: async () => ({ tokens: 18_450, dollars: 0.0123 })
    }
  }
}
