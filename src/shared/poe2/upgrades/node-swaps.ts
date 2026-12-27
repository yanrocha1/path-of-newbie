import type {
  Poe2MeasuredNodeSwap,
  Poe2NodeSwap,
  Poe2NodeToAdd,
  Poe2NodeToRemove,
  Poe2NodeValues,
  Poe2UpgradeGain
} from '../engine/upgrade-values'
import type { SearchGoal } from '../trade/item-search'
import { losesNothing, worthOf } from './gain'

const WORTH_SWAPPING = 0.01
/** Products only guide the choice; the engine measures the swap whole before anyone sees it. */
const ROUGH_SLACK = 0.03
const MOST_NODE_SWAPS = 20
/** Giving back a point that worsens something costs this much more, whatever its share. */
const WORSE_COST = 0.02
const KEPT = ['hits', 'toughness', 'minionToughness', 'area'] as const

const together = (
  changes: readonly { readonly gain: Poe2UpgradeGain }[],
  stat: keyof Poe2UpgradeGain
): number => changes.reduce((product, { gain }) => product * (1 + (gain[stat] ?? 0)), 1) - 1

const costOf = ({ gain, worse }: Poe2NodeToRemove): number =>
  worse.length * WORSE_COST +
  Math.max(0, gain.spiritUsed ?? 0) +
  KEPT.reduce((sum, stat) => sum + Math.max(0, -(gain[stat] ?? 0)), 0)

/** A keystone changes how the character plays, and a line PoB2 ignores may be the catch. */
const offered = (add: Poe2NodeToAdd): boolean => add.fullyRead && add.kind !== 'keystone'

/** Branches to give back for `add`, cheapest per point first, without cutting its own path. */
function pointsFor(
  add: Poe2NodeToAdd,
  branches: readonly Poe2NodeToRemove[]
): readonly Poe2NodeToRemove[] | null {
  const taken = new Set<number>()
  const chosen: Poe2NodeToRemove[] = []
  for (const branch of branches) {
    const cuts = add.from !== null && branch.nodes.includes(add.from)
    if (cuts || branch.nodes.some((id) => taken.has(id))) {
      continue
    }
    chosen.push(branch)
    branch.nodes.forEach((id) => taken.add(id))
    if (taken.size >= add.points) {
      // Whatever a later, bigger branch made needless goes back to the build.
      let spare = taken.size - add.points
      return chosen.filter(({ points }) => {
        const needless = points <= spare
        spare -= needless ? points : 0
        return !needless
      })
    }
  }
  return null
}

/** Swaps worth measuring: one new path for branches of today with as many points or more. */
export function nodeSwapCandidates(values: Poe2NodeValues): readonly Poe2NodeSwap[] {
  const unseen = new Set(values.removes.filter(({ seen }) => !seen).map(({ id }) => id))
  const branches = values.removes
    .filter((branch) => branch.lacks === null && !branch.nodes.some((id) => unseen.has(id)))
    .toSorted((a, b) => costOf(a) / a.points - costOf(b) / b.points)
  return values.adds
    .filter(offered)
    .flatMap((add) => {
      const remove = pointsFor(add, branches)
      if (!remove) {
        return []
      }
      const all = [add, ...remove]
      const better = Math.max(together(all, 'hits'), together(all, 'toughness'))
      const keeps =
        together(all, 'spiritUsed') <= ROUGH_SLACK &&
        KEPT.every((stat) => together(all, stat) >= -ROUGH_SLACK)
      return better > 0 && keeps ? [{ swap: { add, remove }, better }] : []
    })
    .toSorted((a, b) => b.better - a.better)
    .slice(0, MOST_NODE_SWAPS)
    .map(({ swap }) => swap)
}

export function bestNodeSwaps(
  swaps: readonly Poe2MeasuredNodeSwap[],
  goal: SearchGoal,
  minion: boolean
): readonly Poe2MeasuredNodeSwap[] {
  const worth = (swap: Poe2MeasuredNodeSwap): number => worthOf(swap.gain, goal, minion)
  return swaps
    .filter((swap) => losesNothing(swap) && worth(swap) >= WORTH_SWAPPING)
    .toSorted((a, b) => worth(b) - worth(a))
}

/** New nodes for points the person may still have, should every campaign reward be taken. */
export function nodesForSparePoints(
  values: Poe2NodeValues,
  goal: SearchGoal
): readonly Poe2NodeToAdd[] {
  const spare = values.mostPoints - values.pointsUsed
  const worth = (add: Poe2NodeToAdd): number => worthOf(add.gain, goal, values.minion)
  return values.adds
    .filter((add) => offered(add) && add.points <= spare && losesNothing(add))
    .filter((add) => worth(add) >= WORTH_SWAPPING)
    .toSorted((a, b) => worth(b) / b.points - worth(a) / a.points)
}

/** Keystones within reach that give something, best first. Each one changes how the build is played,
 *  so they are shown with what they cost and never enter a plan by themselves. The gain counts on
 *  `points` the person still has to find, and one with a line PoB2 ignores is left out. */
export const keystoneOptions = (values: Poe2NodeValues, goal: SearchGoal): Poe2NodeToAdd[] =>
  values.adds
    .filter(
      ({ kind, fullyRead, gain }) =>
        kind === 'keystone' && fullyRead && worthOf(gain, goal, values.minion) > 0
    )
    .toSorted((a, b) => worthOf(b.gain, goal, values.minion) - worthOf(a.gain, goal, values.minion))
