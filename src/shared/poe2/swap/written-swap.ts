import { planSuggestion, type PlanSuggestion } from '../plan/plan-suggestion'
import { SWAP_LIMITS, swapSuggestion, type SwapSuggestion } from './swap-suggestion'

/** What a block says, or null when it cannot be used. */
export function writtenSwap(body: string): SwapSuggestion | PlanSuggestion | null {
  if (body.length > SWAP_LIMITS.block) {
    return null
  }
  try {
    const written: unknown = JSON.parse(body)
    return planSuggestion(written) ?? swapSuggestion(written)
  } catch {
    return null
  }
}
