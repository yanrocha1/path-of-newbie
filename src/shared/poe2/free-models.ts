import type { SessionOptionSelectChoice } from '../native-chat/input/native-chat-session-options'

/** Its provider says it keeps nothing and trains on nothing (opencode.ai/docs/zen, 2026-12-24). */
export const DEFAULT_FREE_MODEL = 'opencode/deepseek-v4.1-flash-free'

/** The ones worth showing, in the order they replace each other; the catalogue changes often. */
const KNOWN_FREE_MODELS = [DEFAULT_FREE_MODEL, 'opencode/big-pickle', 'opencode/iceman-free']

/** OpenCode names each free model so, and lists the paid ones beside them for whoever signed in. */
const FREE_MODEL = /^opencode\/(?:big-pickle|[\w.-]+-free)$/

export const isFreeModel = (model: string): boolean => FREE_MODEL.test(model)

/** Whether what the person writes may be used to improve the model; so for any we do not know. */
export function freeModelLearns(model: string): boolean {
  return model !== DEFAULT_FREE_MODEL
}

/** The free models to show: the known ones that still exist, or else every free one. */
export function freeModelChoices(
  choices: readonly SessionOptionSelectChoice[],
  picked?: string
): SessionOptionSelectChoice[] {
  const free = choices.filter((choice) => isFreeModel(choice.value))
  const known = KNOWN_FREE_MODELS.flatMap((id) => free.filter((choice) => choice.value === id))
  if (known.length === 0) {
    return free
  }
  const other = free.find((choice) => choice.value === picked && !known.includes(choice))
  return other ? [...known, other] : known
}

/** The person's own pick while it exists, or the best free one that does; never a paid one. */
export function freeModelToUse(
  choices: readonly SessionOptionSelectChoice[],
  picked?: string
): string | undefined {
  const free = freeModelChoices(choices, picked)
  return (free.find((choice) => choice.value === picked) ?? free[0])?.value
}
