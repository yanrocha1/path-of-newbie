/** Points the campaign gives besides one for each level. */
const REWARD_POINTS = 24

/** The most points of the tree, the ascendancy's apart, that a character of this level can have
 *  spent. Any larger number is of somebody else: a stage of the build, or lines of another one. */
export const mostPointsAt = (level: number): number => Math.max(0, level - 1) + REWARD_POINTS

/** One more comes from the maps, and nothing tells who has it. */
const POINT_OF_THE_MAPS = 1
export const MAPS_FROM = 65

/** The same, with the one of the maps for who may be there already: what the game or a build shows is
 *  only too many above this. Never what to suppose of somebody. */
export const mostEverAt = (level: number): number =>
  mostPointsAt(level) + (level >= MAPS_FROM ? POINT_OF_THE_MAPS : 0)

/** With the points of a set of weapons, the same reward is spent once in each set, so the tree can
 *  show this many more. */
export const mostShownAt = (level: number): number =>
  mostEverAt(level) + mostEverAt(level) - Math.max(0, level - 1)

/** By then the campaign gave them all. */
const REWARDS_UNTIL = 65

/** About the level at which somebody has this many points of the tree, with the rewards of the campaign
 *  coming little by little. A guess, to be said as one. */
export function levelForPoints(points: number): number {
  let level = 1
  const pointsAt = (at: number): number =>
    at - 1 + REWARD_POINTS * Math.min(1, (at - 1) / (REWARDS_UNTIL - 1))
  while (level < 100 && pointsAt(level) < points) {
    level += 1
  }
  return level
}
