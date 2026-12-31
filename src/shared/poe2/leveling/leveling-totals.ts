import { CAMPAIGN, type CampaignGives } from './campaign-table'
import { bonusStep, type LevelingMarks } from './leveling-saved'
import {
  ENDGAME_ACT,
  type LevelingPlan,
  type LevelingStep,
  type LevelingTotals
} from './leveling-types'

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

/** What the campaign gave so far, and all it gives. */
export function earnedOf(
  steps: readonly LevelingStep[],
  marks: LevelingMarks,
  isOver: boolean
): LevelingPlan['earned'] {
  const has = (id: string): boolean =>
    steps.some((step) => step.id === id && (step.state === 'done' || step.state === 'seen'))
  const counted = CAMPAIGN.rewards.filter(({ act }) => act !== ENDGAME_ACT || isOver)
  const taken = counted.filter(({ id }) => has(bonusStep(id)))
  // What a choice adds is only of who took it: it counts on both sides.
  const chosen = taken.flatMap(({ id, options }) =>
    options.filter((one) => one.id === marks.options[bonusStep(id)]).map(({ adds }) => adds)
  )
  const trials = CAMPAIGN.ascensions.filter(({ act }) => act !== ENDGAME_ACT || isOver)
  const passed = trials.filter(({ upTo }) => has(`ascendancy/${upTo}`))
  const ofTrials = (some: typeof trials): CampaignGives => ({ ascendancy: some.length * 2 })
  return {
    has: summed([...taken.map(({ gives }) => gives), ...chosen, ofTrials(passed)]),
    all: summed([...counted.map(({ gives }) => gives), ...chosen, ofTrials(trials)])
  }
}
