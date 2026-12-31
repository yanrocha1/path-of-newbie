import { CAMPAIGN } from './campaign-table'
import { LEVELING_ACTS, type LevelingActId } from './leveling-types'

export const LAST_LEVEL = 100
export const ENDGAME_LEVEL = CAMPAIGN.acts.at(-1)?.from ?? 65

export const span = (act: LevelingActId): { readonly from: number; readonly end: number } => {
  const { from, to } = CAMPAIGN.acts[act - 1]!
  return { from, end: to === null ? LAST_LEVEL : to - 1 }
}

/** Each act gets what comes in with the stages that begin in it. */
export const actOf = (level: number): LevelingActId =>
  LEVELING_ACTS.findLast((act) => span(act).from <= level) ?? 1
