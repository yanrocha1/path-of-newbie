import type {
  Poe2MeasuredChange,
  Poe2UpgradeGain,
  Poe2UpgradeMends
} from '../engine/upgrade-values'
import type { SearchGoal } from '../trade/item-search'

/** What the person would hardly notice. */
const SPIRIT_OK = 0.01

export function worthOf(gain: Poe2UpgradeGain, goal: SearchGoal, minion: boolean): number {
  const damage = goal === 'toughness' ? 0 : Math.log1p((minion ? gain.hits : gain.damage) ?? 0)
  const toughness = goal === 'damage' ? 0 : Math.log1p(gain.toughness ?? 0)
  return damage + toughness
}

/** An upgrade never takes from one side to give to another, nor asks for what the person lacks.
 *  A higher mana cost is not a loss by itself, but whoever shows the upgrade must say it. */
export function losesNothing({ gain, worse, lacks }: Poe2MeasuredChange): boolean {
  return lacks === null && worse.length === 0 && (gain.spiritUsed ?? 0) <= SPIRIT_OK
}

/** How many things the build is short of today it would no longer be. None when it would be short of
 *  another one instead: that only moves the hole. */
export const solvedBy = ({
  lacks,
  mends = {}
}: Pick<Poe2MeasuredChange, 'lacks'> & { readonly mends?: Poe2UpgradeMends }): number =>
  lacks ? 0 : Object.values(mends).filter(({ left }) => left === 0).length
