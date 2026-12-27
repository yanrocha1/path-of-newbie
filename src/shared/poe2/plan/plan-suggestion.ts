export const PLAN_GOALS = ['both', 'damage', 'toughness'] as const
export type PlanGoal = (typeof PLAN_GOALS)[number]

/** The AI asks for a plan without naming any change: the engine looks for them all. */
export type PlanSuggestion = {
  readonly kind: 'plan'
  readonly goal: PlanGoal
  /** A new anointment is expensive, so it comes only when the person asked for one. */
  readonly anoint: boolean
}

const FIELDS = ['kind', 'goal', 'anoint']

/** Null for anything that is not exactly a request for a plan. */
export function planSuggestion(value: unknown): PlanSuggestion | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }
  const written: Partial<Record<string, unknown>> = { ...value }
  const { kind, goal = 'both', anoint = false } = written
  const chosen = PLAN_GOALS.find((one) => one === goal)
  return kind === 'plan' &&
    chosen &&
    typeof anoint === 'boolean' &&
    Object.keys(written).every((key) => FIELDS.includes(key))
    ? { kind, goal: chosen, anoint }
    : null
}
