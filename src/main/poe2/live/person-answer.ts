import type { LiveMemory } from './live-memory'
import type { LiveDoubt, Rebuilt } from './rebuilt'

/** Of the characters, which one is played; of the owners, who reached a level. */
export type PersonAnswer = {
  readonly about: LiveDoubt['about']
  /** What was asked, or where the person's own choice is kept. */
  readonly id: string
  readonly key: string
}

/** What the person pressed, or null when it is no longer one of the options. Without a question it is
 *  their own choice, among all there are. */
export function answerTo(
  now: Rebuilt | null,
  question: string | null,
  key: string
): PersonAnswer | null {
  const doubt = now?.doubt ?? null
  const about = question === null ? 'characters' : doubt?.about
  const id = question ?? now?.now
  const options =
    question === null ? (now?.characters ?? []) : doubt?.id === question ? doubt.options : []
  return about && id && options.some((one) => one.key === key) ? { about, id, key } : null
}

export const withAnswer = (memory: LiveMemory, { about, id, key }: PersonAnswer): LiveMemory => ({
  ...memory,
  answers: { ...memory.answers, [about]: { ...memory.answers[about], [id]: key } }
})
