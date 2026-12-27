// poe2: the person's own key goes to OpenCode in one variable, and only when the app's own settings
// for that launch name the provider and the variable. Any other key found on this PC stays out.

/** Each provider's variable, by the name OpenCode itself gives the provider. */
export const AI_KEY_VARIABLES = {
  deepseek: 'DEEPSEEK_API_KEY',
  openrouter: 'OPENROUTER_API_KEY',
  google: 'GOOGLE_GENERATIVE_AI_API_KEY'
} as const

/** The one key variable these settings ask for, or null. */
export function keyVariableIn(settings: string | undefined): string | null {
  if (!settings) {
    return null
  }
  try {
    const parsed: { enabled_providers?: unknown } | null = JSON.parse(settings)
    const enabled = parsed?.enabled_providers
    if (!Array.isArray(enabled) || enabled.length !== 1) {
      return null
    }
    const variable = Object.entries(AI_KEY_VARIABLES).find(([id]) => id === enabled[0])?.[1]
    return variable && settings.includes(`{env:${variable}}`) ? variable : null
  } catch {
    return null
  }
}
