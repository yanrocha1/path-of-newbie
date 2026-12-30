import { HERALD_OF_CHAYULA } from '../../../../shared/poe2/engine/herald-estimate'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { useGameWords } from '../game-tip/use-game-words'
import type { Poe2Texts } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import type { DamageSkill } from './calculated'

/** Of what a damage is, small beside its number: one skill's would be taken for that of the whole build. */
export function sayDamageSkill(
  skill: DamageSkill | undefined,
  { t }: Pick<Poe2Texts, 't'>,
  words: Pick<GameWords, 'name'>
): string | null {
  return skill === undefined ? null : skill === null ? t('numbersTotal') : words.name('gems', skill)
}

/** The explosion wherever only its number comes: its name, and that it is an estimate. */
export function useExplosionName(): string {
  const { t } = useText()
  const words = useGameWords()
  return t('estimateTitle', { skill: words.name('gems', HERALD_OF_CHAYULA) })
}

export function useDamageSkill(skill: DamageSkill | undefined): string | null {
  const texts = useText()
  const words = useGameWords()
  return sayDamageSkill(skill, texts, words)
}
