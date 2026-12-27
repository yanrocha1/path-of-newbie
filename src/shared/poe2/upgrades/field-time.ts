import type { Poe2MinionFacts } from '../engine/not-counted'

/** A guess about the fight, for the person to set. It is never part of a PoB2 number. */
export type FieldGuess = {
  readonly metresBetweenEnemies: number
  /** How long each enemy lives once the minions reach it. */
  readonly secondsOnEach: number
}

export type FieldTime = {
  readonly group: number
  readonly secondsWalking: number
  /** Part of the time it spends hitting, from 0 to 1. */
  readonly hitting: number
  /** Its damage with the walk taken out: good for comparing minions, not as a number of the build. */
  readonly hits: number
}

/** How much of its damage each kind of minion keeps when it has to walk from enemy to enemy. Leaps
 *  and dashes are not known, so a minion that has them does better than this. */
export function fieldTimes(
  minions: readonly Poe2MinionFacts[],
  { metresBetweenEnemies, secondsOnEach }: FieldGuess
): readonly FieldTime[] {
  return minions.map(({ group, hits, metresPerSecond, reach }) => {
    const metres = Math.max(0, metresBetweenEnemies - reach)
    const secondsWalking = metres === 0 ? 0 : metres / metresPerSecond
    const hitting = secondsOnEach > 0 ? secondsOnEach / (secondsOnEach + secondsWalking) : 0
    return { group, secondsWalking, hitting, hits: hits * hitting }
  })
}
