import type { CopiedReason } from '../../../../shared/poe2/copied-item'
import { isLoss } from './is-loss'

/** More of them would be reading, not a glance. */
export const MOST_TOLD = 4
/** However much is missing for the swap, what it gives and what it takes are still seen. */
const LEAST_CHANGES = 2

/** The few that a short answer has room for, in the order they came. `moreWorse`: how many of those
 *  left out make something worse, so that they are still counted. */
export function mostToldOf(
  needs: readonly CopiedReason[],
  reasons: readonly CopiedReason[]
): {
  readonly needs: readonly CopiedReason[]
  readonly reasons: readonly CopiedReason[]
  readonly moreWorse: number
} {
  const asked = needs.slice(0, MOST_TOLD - Math.min(reasons.length, LEAST_CHANGES))
  // One that is missing takes a whole line, where two numbers would fit.
  const changes = reasons.slice(0, Math.max(LEAST_CHANGES, MOST_TOLD - 2 * asked.length))
  const left = [...needs.slice(asked.length), ...reasons.slice(changes.length)]
  return { needs: asked, reasons: changes, moreWorse: left.filter(isLoss).length }
}
