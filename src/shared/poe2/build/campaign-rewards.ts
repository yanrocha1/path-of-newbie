import { treeIn, type BuildSelection } from './build-view'
import rewards from './campaign-rewards.json'
import type { Poe2Build } from './index'

/** What some reward of the campaign gives, and a build can be short of. */
export type RewardedStat = keyof typeof rewards.most

/** The numbers that some reward changes. */
export type RewardedNumber = keyof typeof rewards.marks
/** Of which of them the file marks no reward. A card kept by 0.2.2 has one answer for all. */
export type UncountedRewards = boolean | readonly RewardedNumber[]

const NUMBERS = Object.keys(rewards.marks) as RewardedNumber[]

/** What the game takes from the elemental resistances once the campaign is over. */
export const END_RESISTANCE_PENALTY = rewards.endPenalty

/** Until the engine tells this by itself: a file that marks none of the rewards of a number counts
 *  less of it than the character has. When it does, this file goes, with every `rewardsUncounted`:
 *  in `checkNotices`, in the belt and in the swap card. */
export function uncountedRewards(
  build: Poe2Build,
  selection: BuildSelection
): readonly RewardedNumber[] {
  const marked = new Set(treeIn(build, selection.treeIndex)?.nodes)
  return NUMBERS.filter((number) => !rewards.marks[number].some((id) => marked.has(id)))
}

export function isUncounted(uncounted: UncountedRewards, number: RewardedNumber): boolean {
  return typeof uncounted === 'boolean' ? uncounted : uncounted.includes(number)
}

/** Whether the rewards of a number are not marked and, together, could give what seems short. */
export function rewardsMayCover(
  uncounted: UncountedRewards,
  stat: RewardedStat,
  short: number
): boolean {
  return isUncounted(uncounted, stat) && short <= rewards.most[stat]
}
