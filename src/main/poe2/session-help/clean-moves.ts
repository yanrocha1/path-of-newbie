import {
  stepBy,
  type ByAi,
  type FilterStep,
  type Keepable
} from '../../../shared/poe2/session-help'
import type { HowClean, StepOf } from './filter-steps-file'

// What each answer of the person makes of the step of a character. Nothing here touches a file.

export type CleanMove =
  | { readonly to: 'step'; readonly step: FilterStep }
  /** One step back, as the person asked for when too much is gone. */
  | { readonly to: 'looser' }
  /** All as before the last change. */
  | { readonly to: 'before' }
  | { readonly to: 'keep'; readonly step: FilterStep; readonly keep: readonly Keepable[] }

const howOf = ({ step, keep, raise, on }: HowClean): HowClean => ({ step, keep, raise, on })
const higher = (one: FilterStep, other: FilterStep | null): FilterStep =>
  other !== null && other > one ? other : one

/** One file up of the family for each step up, and one down for each step down. */
function atStep(now: StepOf, step: FilterStep, base: string): HowClean {
  const raise = now.on === base ? now.raise : 0
  return {
    step,
    keep: now.keep,
    raise: step > now.step ? raise + 1 : step < now.step ? Math.max(0, raise - 1) : raise,
    on: base
  }
}

function nextOf(now: StepOf, move: CleanMove, base: string): HowClean | null {
  switch (move.to) {
    case 'step':
      return atStep(now, move.step, base)
    case 'keep':
      return { ...atStep(now, move.step, base), keep: move.keep }
    case 'before':
      return now.before
    case 'looser': {
      if (now.step === 0) {
        return null
      }
      const step = stepBy(now.step, -1)
      return now.before?.step === step && now.before.on === base
        ? { ...now.before, keep: now.keep }
        : atStep(now, step, base)
    }
  }
}

const same = (one: HowClean, other: HowClean): boolean =>
  one.step === other.step &&
  one.raise === other.raise &&
  one.keep.toSorted().join() === other.keep.toSorted().join()

/** Null when it would change nothing. The step of the moment counts as asked: whoever chose does not
 *  hear of it again. */
export function moved(
  now: StepOf,
  move: CleanMove,
  {
    base,
    due,
    at,
    byAi = null
  }: {
    readonly base: string
    readonly due: FilterStep | null
    readonly at: number
    readonly byAi?: ByAi | null
  }
): StepOf | null {
  const next = nextOf(now, move, base)
  if (!next || same(next, now)) {
    return null
  }
  return {
    ...now,
    ...next,
    asked: higher(higher(now.asked, due), next.step),
    before: howOf(now),
    byAi,
    cleanedAt: next.step > 0 && (next.step > now.step || move.to === 'looser') ? at : null
  }
}
