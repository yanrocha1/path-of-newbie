import { ENDGAME_LEVEL } from './act-levels'
import type { LevelingActId, LevelingStep } from './leveling-types'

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

type Known = {
  /** Of all the acts, in order, with their states. */
  readonly steps: readonly LevelingStep[]
  readonly now: LevelingActId
  readonly level: number | null
  /** The change of weapon left behind. */
  readonly change: LevelingStep | null
  /** Points they can spend at this moment, and those that wait for a level or a bonus. */
  readonly possible: ReadonlySet<string>
  readonly waiting: ReadonlySet<string>
  /** The game shows it is still to do. */
  readonly sure: ReadonlySet<string>
  /** Only if a point is left: said beside the next step, and never as it. */
  readonly maybe: ReadonlySet<string>
  /** By a step whose points the person does not have: the bonus that gives them. */
  readonly giving: ReadonlyMap<string, string>
  /** The bonuses that surely were not taken, by their steps. */
  readonly isAbsent: (step: LevelingStep) => boolean
}

/** What to do now, of what can be done now; null when nothing is known to be. Nobody is sent to a bonus
 *  they may have, nor to a gem or a piece of a level still to come. `isLeftOut`: as if it was not there. */
export function nextOf(
  known: Known,
  isLeftOut: (step: LevelingStep) => boolean = () => false
): string | null {
  const { now, level, change, possible, waiting, sure, maybe, giving } = known
  const isReached = (step: LevelingStep): boolean =>
    level === null ||
    (step.kind === 'ascendancy'
      ? // The act of a log that lacks lines says nothing of what they can enter.
        (step.level ?? ENDGAME_LEVEL) <= level + LEVELS_TO_DO_IT
      : (step.level ?? 0) <= level)
  const canDo = (step: LevelingStep): boolean =>
    step.state === 'later' &&
    !isLeftOut(step) &&
    (step.kind === 'bonus' ? known.isAbsent(step) : isReached(step))
  const steps = known.steps.filter(canDo)
  const doable = steps.filter(({ id }) => !waiting.has(id) && !maybe.has(id))
  const behind = doable.filter(({ act }) => act < now)
  const wanted =
    (change && !isLeftOut(change) && isReached(change) ? change : null) ??
    nextIn(
      [
        // The points they have now may be of a step of an act already behind.
        ...behind.filter(({ id }) => possible.has(id)),
        ...doable.filter(({ act }) => act === now)
      ],
      level,
      ({ id }) => sure.has(id)
    ) ??
    behind.find(({ kind }) => kind === 'bonus' || kind === 'ascendancy') ??
    doable.find(({ act }) => act > now)
  // Nobody spends what they do not have: first the bonus that gives it.
  return wanted ? (giving.get(wanted.id) ?? wanted.id) : null
}
