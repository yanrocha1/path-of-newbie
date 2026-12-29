import { STATS, type StatId } from '../../../../shared/poe2/highlight-targets'
import type { Poe2CalculatedStats } from '../../../../shared/poe2/engine'
import { shownDamageOf, shownNumbers } from '../build/calculated'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { CompareLine } from '../system/Compare'
import { DAMAGE_LABEL } from './Vitals'

const LABELS = {
  life: 'life',
  shield: 'shieldShort',
  fire: 'fire',
  cold: 'cold',
  lightning: 'lightning',
  chaos: 'chaos'
} as const satisfies Record<Exclude<StatId, 'damage'>, TextKey>
const PERCENT: ReadonlySet<StatId> = new Set(['fire', 'cold', 'lightning', 'chaos'])

/** What changes in the character with another piece on: the damage first, and only what the engine
 *  knows on both sides. */
export function changesOfBuild(
  now: Poe2CalculatedStats,
  then: Poe2CalculatedStats,
  { t, n }: Pick<Poe2Texts, 't' | 'n'>
): readonly CompareLine[] {
  const [before, after] = [shownNumbers(now), shownNumbers(then)]
  const isSameDamage = shownDamageOf(now) === shownDamageOf(then)
  const written = (stat: StatId, value: number): string =>
    PERCENT.has(stat) ? `${n(value)}%` : n(value)
  return ['damage' as const, ...STATS.filter((stat) => stat !== 'damage')].flatMap((stat) => {
    const [was, is] = [before[stat], after[stat]]
    if (was === undefined || is === undefined || was === is) {
      return []
    }
    if (stat === 'damage' && !isSameDamage) {
      return []
    }
    return [
      {
        name: t(stat === 'damage' ? DAMAGE_LABEL[shownDamageOf(now)] : LABELS[stat]),
        before: written(stat, was),
        after: written(stat, is),
        turn: is > was ? ('better' as const) : ('worse' as const)
      }
    ]
  })
}
