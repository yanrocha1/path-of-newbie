import { useMemo } from 'react'
import {
  isPercent,
  type PathNumbers,
  type PathValue,
  type TableNumber
} from '../../../../shared/poe2/paths'
import { useExplosionName } from '../build/damage-skill'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { TABLE_LOOKS } from './number-names'

export type NumberText = {
  readonly label: (id: TableNumber) => string
  readonly value: (id: TableNumber, value: PathValue) => string
  /** Empty where there is no difference to tell. */
  readonly change: (id: TableNumber, change: number | null) => string
}

/** How the numbers of some builds, side by side, are said. */
export function useNumberText(all: readonly PathNumbers[]): NumberText {
  const { t, n } = useText()
  const words = useGameWords()
  const explosionName = useExplosionName()
  return useMemo(() => {
    const written = (id: TableNumber, value: number): string =>
      `${n(value)}${isPercent(id) ? '%' : ''}`
    const [first] = all
    return {
      label: (id) => {
        if (id === 'total_dps' && all.every(({ totalFrom }) => totalFrom === first?.totalFrom)) {
          return t(
            first?.totalFrom === 'minion'
              ? 'numbersTotalMinion'
              : first?.totalFrom === 'mixed'
                ? 'numbersTotalMixed'
                : 'numbersTotal'
          )
        }
        if (id === 'main_skill_dps' && first?.skill) {
          const { skill, damageFrom } = first
          if (all.every((one) => one.skill === skill && one.damageFrom === damageFrom)) {
            return t(damageFrom === 'minion' ? 'numbersSkillMinion' : 'numbersSkill', {
              skill: words.name('gems', skill)
            })
          }
        }
        return id === 'explosion_dps' ? explosionName : t(TABLE_LOOKS[id][0])
      },
      value: (id, value) =>
        value === null
          ? t('notInformed')
          : value === 'immune'
            ? t('numbersImmune')
            : written(id, value),
      change: (id, change) =>
        change ? `${change > 0 ? '+' : '−'}${written(id, Math.abs(change))}` : ''
    }
  }, [all, t, n, words, explosionName])
}
