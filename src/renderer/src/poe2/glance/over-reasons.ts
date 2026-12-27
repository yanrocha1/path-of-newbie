import type { CopiedReason, CopiedResult } from '../../../../shared/poe2/copied-item'
import { isLoss } from '../copied-item/is-loss'

const MOST = 3

/** The few that fit in a glance. What is missing comes first, and a loss is never left out for a
 *  gain; `worse` is how many more there are than the ones here. */
export function fewReasons({ needs, reasons, moreWorse }: CopiedResult): {
  readonly shown: readonly CopiedReason[]
  readonly worse: number
} {
  const all = [...needs, ...reasons]
  const shown = all.slice(0, MOST)
  const loss = reasons.find(isLoss)
  if (loss && !shown.some(isLoss)) {
    shown.splice(-1, 1, loss)
  }
  const hidden = all.filter((one) => isLoss(one) && !shown.includes(one)).length
  return { shown, worse: moreWorse + hidden }
}
