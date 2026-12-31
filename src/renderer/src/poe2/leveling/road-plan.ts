import type {
  LevelingAct,
  LevelingActId,
  LevelingPlan,
  LevelingStep
} from '../../../../shared/poe2/leveling'

/** What the person looks at; both null follow the game. */
export type Look = { readonly act: LevelingActId | null; readonly step: string | null }
export const AT_NOW: Look = { act: null, step: null }

export const isDone = ({ state }: Pick<LevelingStep, 'state'>): boolean =>
  state === 'done' || state === 'seen'

export function stepOf(plan: LevelingPlan, id: string | null): LevelingStep | null {
  return (id && plan.acts.flatMap(({ steps }) => steps).find((step) => step.id === id)) || null
}

export type Shown = {
  /** The act where the next step is, and the one on the road. */
  readonly home: LevelingActId
  readonly act: LevelingAct | undefined
  readonly next: LevelingStep | null
  /** The step the title speaks of; null in another act, until one is chosen. */
  readonly step: LevelingStep | null
}

/** A step or an act that is no longer in the plan is not looked at any more. */
export function shownOf(plan: LevelingPlan, look: Look): Shown {
  const next = stepOf(plan, plan.next)
  const home = next?.act ?? plan.now
  const chosen = stepOf(plan, look.step)
  const id = chosen?.act ?? look.act ?? home
  return {
    home,
    act: plan.acts.find((act) => act.id === id),
    next,
    step: chosen ?? (id === home ? next : null)
  }
}

/** What only a later level gives was never left behind, wherever the plan has it. The level of a bonus is
 *  the one of its area. */
export const isToCome = ({ kind, level }: LevelingStep, now: number | null): boolean =>
  kind !== 'bonus' && kind !== 'ascendancy' && level !== null && now !== null && level > now

/** Whether a step is still to come. */
export const hasMore = ({ acts }: LevelingPlan): boolean =>
  acts.some(({ steps }) => steps.some((step) => !isDone(step)))
