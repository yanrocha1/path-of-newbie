import type { CopiedReason } from '../../../../shared/poe2/copied-item'

export const isLoss = (one: CopiedReason): boolean =>
  one.is === 'lack' || (one.is === 'number' && !one.better)
