import type { SessionOptionSelectChoice } from '../../native-chat/input/native-chat-session-options'
import { providerOfModel, type KeyProviderId } from './providers'

/** Families, never exact models: the names change often, and the ones here came from memory (not
 *  confirmed). Only what OpenCode lists is ever shown. First family found: the suggestion. */
const FAMILIES: Record<KeyProviderId, readonly RegExp[]> = {
  deepseek: [
    /^deepseek\/deepseek-(?:v[\d.]+-)?flash$/,
    /^deepseek\/deepseek-chat$/,
    /^deepseek\/deepseek-v[\d.]+$/,
    /^deepseek\/deepseek-(?:v[\d.]+-)?pro$/,
    /^deepseek\/deepseek-reasoner$/
  ],
  google: [
    /^google\/gemini-[\d.]+-flash$/,
    /^google\/gemini-[\d.]+-flash-lite$/,
    /^google\/gemini-[\d.]+-pro$/,
    /^google\/gemini-[\d.]+-flash-preview$/,
    /^google\/gemini-[\d.]+-pro-preview$/
  ],
  openrouter: [
    /^openrouter\/deepseek\/deepseek-(?:chat-)?v[\d.]+(?:-flash)?$/,
    /^openrouter\/google\/gemini-[\d.]+-flash$/,
    /^openrouter\/openai\/gpt-[\d.]+-mini$/,
    /^openrouter\/anthropic\/claude-haiku-[\d.]+$/,
    /^openrouter\/qwen\/qwen[\d.]+-coder(?:-plus)?$/
  ]
}

const MOST_WITHOUT_FAMILY = 5

/** Only the models this key pays for. */
export const modelsOfKey = (
  provider: KeyProviderId,
  choices: readonly SessionOptionSelectChoice[]
): SessionOptionSelectChoice[] =>
  choices.filter((choice) => providerOfModel(choice.value) === provider)

const newestFirst = (one: SessionOptionSelectChoice, other: SessionOptionSelectChoice): number =>
  other.value.localeCompare(one.value, 'en', { numeric: true })

export type KeyModels = {
  short: SessionOptionSelectChoice[]
  /** Said to be the suggestion, and never picked by itself. */
  suggested: string | null
}

/** The few worth showing, the newest of each family, and always the one in use. */
export function keyModels(
  provider: KeyProviderId,
  choices: readonly SessionOptionSelectChoice[],
  picked?: string
): KeyModels {
  const all = modelsOfKey(provider, choices)
  const known = FAMILIES[provider].flatMap(
    (family) =>
      all
        .filter((choice) => family.test(choice.value))
        .sort(newestFirst)
        .at(0) ?? []
  )
  const short = known.length > 0 ? known : all.slice(0, MOST_WITHOUT_FAMILY)
  const inUse = all.find((choice) => choice.value === picked && !short.includes(choice))
  return { short: inUse ? [...short, inUse] : short, suggested: known[0]?.value ?? null }
}

/** The person's own pick while the provider still has it. Never another one in its place. */
export const keyModelToUse = (
  provider: KeyProviderId | null,
  choices: readonly SessionOptionSelectChoice[],
  picked?: string
): string | undefined =>
  provider !== null && modelsOfKey(provider, choices).some((choice) => choice.value === picked)
    ? picked
    : undefined

const MOST_FOUND = 40

/** Every word typed must be in the name. */
export function searchKeyModels(
  provider: KeyProviderId,
  choices: readonly SessionOptionSelectChoice[],
  typed: string
): SessionOptionSelectChoice[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  return words.length === 0
    ? []
    : modelsOfKey(provider, choices)
        .filter((choice) => {
          const name = `${choice.value} ${choice.label}`.toLowerCase()
          return words.every((word) => name.includes(word))
        })
        .slice(0, MOST_FOUND)
}
