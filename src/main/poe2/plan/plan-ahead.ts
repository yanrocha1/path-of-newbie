import { planDetails } from '../../../shared/poe2/plan/plan-told'
import type { PlanDesk } from './plan-desk'

let desk: Pick<PlanDesk, 'newestOf'> | null = null

export function tellPlansFrom(source: Pick<PlanDesk, 'newestOf'>): void {
  desk = source
}

let improved: (() => Promise<string | null>) | null = null

/** What the person found without any AI, for the conversations that asked for no plan of their own. */
export function tellImprovedFrom(source: () => Promise<string | null>): void {
  improved = source
}

/** The plan a conversation asked for, in what the AI is told of it, or what the app found by itself;
 *  null without either. */
export async function readPlanAhead(sessionId: string): Promise<string | null> {
  // A plan is named by its conversation and the answer that asked for it.
  const state = await desk?.newestOf((id) => id.includes(`:${sessionId}/`))
  return (state && planDetails(state)) ?? (await improved?.()) ?? null
}
