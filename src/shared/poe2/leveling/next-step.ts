import type { LevelingStep } from './leveling-types'

/** Past these levels, what a level asked was done or was skipped: it no longer holds the way. */
const LEVELS_TO_DO_IT = 3

/** The first one still to do. A bonus waits for the person; what only the level asks does not, and of
 *  what is all behind the newest counts. */
export const nextIn = (
  steps: readonly LevelingStep[],
  level: number | null,
  /** Whether the game shows that this one is still to do. */
  isKnown: (step: LevelingStep) => boolean = () => false
): LevelingStep | undefined =>
  steps.find(
    (step) =>
      step.kind === 'bonus' ||
      step.kind === 'ascendancy' ||
      isKnown(step) ||
      (step.level ?? Infinity) >= (level ?? 0) - LEVELS_TO_DO_IT
  ) ?? steps.find((step) => step.level === steps.at(-1)?.level)
