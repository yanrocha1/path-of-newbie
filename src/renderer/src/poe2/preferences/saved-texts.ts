import { isAiId, type AiId } from '../ai/ai-registry'

/** More than the list of conversations usually has: without its line one can only be read. */
const KEPT_CHATS = 500

/** Only the texts of what was saved by name; anything else there is left out. */
export function savedTexts(value: unknown): Record<string, string> {
  return Object.fromEntries(
    Object.entries(value && typeof value === 'object' ? value : {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  )
}

/** With one more, and only the latest conversations. */
export function withLatest<T extends string>(
  saved: Readonly<Record<string, T>>,
  id: string,
  value: T
): Record<string, T> {
  return { ...Object.fromEntries(Object.entries(saved).slice(1 - KEPT_CHATS)), [id]: value }
}

/** The model and effort of each AI the app still knows. */
export function savedAiOptions(
  value: unknown
): Readonly<Partial<Record<AiId, Readonly<Record<string, string>>>>> {
  return Object.fromEntries(
    Object.entries(value && typeof value === 'object' ? value : {})
      .filter(([id]) => isAiId(id))
      .map(([id, options]) => [id, savedTexts(options)])
  )
}
