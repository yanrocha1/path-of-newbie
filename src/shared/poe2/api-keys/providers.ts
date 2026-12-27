/** Whose key it is, under the name OpenCode gives each one. */
export const KEY_PROVIDERS = ['deepseek', 'openrouter', 'google'] as const
export type KeyProviderId = (typeof KEY_PROVIDERS)[number]

export type KeyProvider = {
  name: string
  /** The company's own page where the person makes the key. */
  keyPage: string
  /** What the company says of the data; null while the app has no source for it. */
  dataPage: string | null
}

export const KEY_PROVIDER_FACTS: Record<KeyProviderId, KeyProvider> = {
  deepseek: {
    name: 'DeepSeek',
    keyPage: 'https://platform.deepseek.com/api_keys',
    dataPage: null
  },
  openrouter: {
    name: 'OpenRouter',
    keyPage: 'https://openrouter.ai/keys',
    dataPage: 'https://openrouter.ai/openrouter/free'
  },
  google: {
    name: 'Google AI Studio',
    keyPage: 'https://aistudio.google.com/apikey',
    dataPage: 'https://ai.google.dev/gemini-api/terms'
  }
}

export function isKeyProviderId(value: unknown): value is KeyProviderId {
  return KEY_PROVIDERS.some((id) => id === value)
}

/** `openrouter/deepseek/…` is OpenRouter's: only the first name says whose key pays. */
export function providerOfModel(model: unknown): KeyProviderId | null {
  if (typeof model !== 'string' || !/^[^/\s]+\/\S+$/.test(model)) {
    return null
  }
  const id = model.slice(0, model.indexOf('/'))
  return isKeyProviderId(id) ? id : null
}
