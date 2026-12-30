import { STATS, type StatId } from '../../../../shared/poe2/highlight-targets'
import { HERALD_OF_CHAYULA } from '../../../../shared/poe2/engine/herald-estimate'
import { bothDamages } from '../../../../shared/poe2/engine/shown-numbers'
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
  const [was, is] = [bothDamages(now), bothDamages(then)]
  const of = (
    stats: Poe2CalculatedStats,
    both: ReturnType<typeof bothDamages>
  ): Partial<Record<StatId, number>> => ({
    ...shownNumbers(stats),
    ...(both?.attack != null && { damage: Math.round(both.attack) })
  })
  const [before, after] = [of(now, was), of(then, is)]
  const [explodes, willExplode] = [was, is].map((both) => Math.round(both?.explosion ?? 0)) as [
    number,
    number
  ]
  const isSameDamage = shownDamageOf(now) === shownDamageOf(then)
  const written = (stat: StatId, value: number): string =>
    PERCENT.has(stat) ? `${n(value)}%` : n(value)
  const explosion: readonly CompareLine[] =
    explodes === willExplode
      ? []
      : [
          {
            name: t('estimateTitle', { skill: HERALD_OF_CHAYULA }),
            before: n(explodes),
            after: n(willExplode),
            turn: willExplode > explodes ? 'better' : 'worse'
          }
        ]
  const others = ['damage' as const, ...STATS.filter((stat) => stat !== 'damage')].flatMap(
    (stat) => {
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
    }
  )
  const at = others[0]?.name === t(DAMAGE_LABEL[shownDamageOf(now)]) ? 1 : 0
  return [...others.slice(0, at), ...explosion, ...others.slice(at)]
}
