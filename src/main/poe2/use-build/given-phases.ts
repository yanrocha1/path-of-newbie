import { attachedPhases } from '../attachments/attachments-door'
import type { AttachedPhase, UnreadWhy } from '../attachments/given-files'
import { guideOfText } from '../build/part-files'

/** A `.build` file the player handed over, or one of the PC. */
export type Phase = {
  readonly id: string
  readonly fileName: string
  readonly guide: string
  /** Null for one that cannot be read. */
  readonly text: string | null
  readonly why?: UnreadWhy
  readonly at?: number
}
export type ReadPhase = Phase & { readonly text: string }

export const phaseFrom = ({ key, name, text, why, at }: AttachedPhase): Phase => ({
  id: key,
  fileName: name,
  guide: '',
  text,
  at,
  ...(why && { why })
})

/** Null for one that does not open. */
const guideIn = ({ text }: Phase): string | null => {
  try {
    return text === null ? null : guideOfText(text)
  } catch {
    return null
  }
}
export const opensIn = (one: Phase): one is ReadPhase => guideIn(one) !== null

export type GivenWith = {
  /** Those of the same message, and those of the same guide whenever they came. */
  readonly more: readonly Phase[]
  /** Of other messages, with nothing that says whether they go with it. */
  readonly apart: readonly Phase[]
}

export async function givenWith(first: Phase, sessionId: string): Promise<GivenWith> {
  const guide = guideIn(first)
  const rest = (await attachedPhases(sessionId)).map(phaseFrom).filter(({ id }) => id !== first.id)
  const more = rest.filter(
    (one) => (one.at === first.at && Number(one.at) > 0) || Boolean(guide && guideIn(one) === guide)
  )
  // Sent again because it did not open: the one that opens is the phase.
  const isAgain = (one: Phase): boolean =>
    !opensIn(one) &&
    [first, ...rest].some((other) => opensIn(other) && other.fileName === one.fileName)
  const isOtherGuide = (one: Phase): boolean => Boolean(guide && guideIn(one))
  return {
    more,
    apart:
      first.at === undefined
        ? []
        : rest.filter((one) => !more.includes(one) && !isAgain(one) && !isOtherGuide(one))
  }
}
