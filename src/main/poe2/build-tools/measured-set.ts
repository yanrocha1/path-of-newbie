import {
  lacksOf,
  mayBegin,
  solveSet,
  tally,
  type Balance,
  type GearSet,
  type SetProblem
} from '../../../shared/poe2/shopping'
import type { PutOn, Shopper } from '../shopping/measure-shopper'
import { knownStats, tableValues } from './told-numbers'

const SPARE_WORTH = 0.08
const ENOUGH_SPARES = 5

export type Picked = { readonly set: GearSet; readonly after: Shopper; readonly balance: Balance }

/** How much the character wins, whatever the kind of build. */
function powerOf({ chosen, measured }: Shopper): number {
  const { total_dps, main_skill_dps, explosion_dps, life, energy_shield } = tableValues(
    knownStats(chosen, measured)
  )
  const damage = (total_dps ?? main_skill_dps ?? 0) + (explosion_dps ?? 0)
  return Math.log(Math.max(1, damage)) + Math.log(Math.max(1, (life ?? 0) + (energy_shield ?? 0)))
}

/** Of the few that close by the count, the one that the engine says closes and is best. */
export async function measuredBest(
  problem: SetProblem,
  putOn: (set: GearSet) => readonly PutOn[],
  measure: (pieces: readonly PutOn[]) => Promise<{ shopper: Shopper; balance: Balance }>,
  isLate: () => boolean
): Promise<Picked | null> {
  let now = problem
  // What the count does not see, such as "increased attributes", it learns from the engine once.
  for (const isLast of [false, true]) {
    const sets = solveSet(now)
    const picked: Picked[] = []
    for (const set of sets) {
      if (picked.length > 0 && isLate()) {
        break
      }
      const { shopper, balance } = await measure(putOn(set))
      if (lacksOf(balance).length === 0) {
        picked.push({ set, after: shopper, balance })
      } else if (picked.length === 0 && set === sets[0]) {
        const given = (need: keyof typeof now.has): number =>
          now.has[need] + set.chosen.reduce((sum, { gives }) => sum + gives[need], 0)
        now = {
          ...now,
          has: tally((need) => now.has[need] + balance.has[need] - given(need)),
          asks: tally((need) => Math.max(now.asks[need], balance.asks[need]))
        }
      }
    }
    const safe = picked.filter(({ set }) => mayBegin(set))
    const worth = ({ set, after }: Picked): number =>
      powerOf(after) + SPARE_WORTH * Math.min(ENOUGH_SPARES, ...set.spares.values())
    const [best] = (safe.length > 0 ? safe : picked).toSorted((a, b) => worth(b) - worth(a))
    if (best || isLast || now === problem) {
      return best ?? null
    }
  }
  return null
}
