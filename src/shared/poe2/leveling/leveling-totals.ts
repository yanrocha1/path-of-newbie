import type { CampaignGives } from './campaign-table'
import type { LevelingTotals } from './leveling-types'

const NOTHING: LevelingTotals = {
  points: 0,
  spirit: 0,
  fire: 0,
  cold: 0,
  lightning: 0,
  life: 0,
  lifePercent: 0,
  manaPercent: 0,
  charms: 0,
  ascendancy: 0
}

export const summed = (all: readonly CampaignGives[]): LevelingTotals => {
  const sums = { ...NOTHING }
  for (const one of all) {
    for (const key of Object.keys(sums) as (keyof LevelingTotals)[]) {
      sums[key] += one[key] ?? 0
    }
  }
  return sums
}
