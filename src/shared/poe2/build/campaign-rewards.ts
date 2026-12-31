import { treeIn, type BuildSelection } from './build-view'
import rewards from './campaign-rewards.json'
import type { Poe2Build } from './index'

/** What some reward of the campaign gives, and a build can be short of. */
export type RewardedStat = keyof typeof rewards.most

/** The numbers that some reward changes. */
export type RewardedNumber = keyof typeof rewards.marks
/** Of a person: the most the rewards nobody knows they took could still give of each number. */
export type RewardsLeft = Readonly<Partial<Record<RewardedNumber, number>>>
/** Of which of them the file marks no reward, or what is left for a person. A card kept by 0.2.2 has
 *  one answer for all. */
export type UncountedRewards = boolean | readonly RewardedNumber[] | { readonly left: RewardsLeft }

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

const isLeft = (uncounted: UncountedRewards): uncounted is { readonly left: RewardsLeft } =>
  typeof uncounted === 'object' && 'left' in uncounted

export function isUncounted(uncounted: UncountedRewards, number: RewardedNumber): boolean {
  return isLeft(uncounted)
    ? (uncounted.left[number] ?? 0) > 0
    : typeof uncounted === 'boolean'
      ? uncounted
      : uncounted.includes(number)
}

/** The most the rewards not counted could give of it. */
export const rewardsLeft = (uncounted: UncountedRewards, stat: RewardedStat): number =>
  isLeft(uncounted)
    ? (uncounted.left[stat] ?? 0)
    : isUncounted(uncounted, stat)
      ? rewards.most[stat]
      : 0

/** Whether the rewards of a number are not marked and, together, could give what seems short. */
export function rewardsMayCover(
  uncounted: UncountedRewards,
  stat: RewardedStat,
  short: number
): boolean {
  return isUncounted(uncounted, stat) && short <= rewardsLeft(uncounted, stat)
}
