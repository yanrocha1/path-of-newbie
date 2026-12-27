import { useMemo } from 'react'
import type { AtlasGoal, AtlasLeftOut, AtlasTrait, AtlasWhy } from '../../../../shared/poe2/atlas'
import { useText, type TextKey } from '../i18n/use-text'

export const GOAL_WORDS: Record<AtlasGoal, TextKey> = {
  currency: 'atlasGoalCurrency',
  gear: 'atlasGoalGear',
  experience: 'atlasGoalExperience',
  bosses: 'atlasGoalBosses',
  safety: 'atlasGoalSafety'
}

export const TRAIT_WORDS = {
  damage: {
    physical: 'atlasPhysical',
    fire: 'fire',
    cold: 'cold',
    lightning: 'lightning',
    chaos: 'chaos'
  },
  defence: { armour: 'atlasArmour', evasion: 'atlasEvasion', 'energy-shield': 'atlasShield' },
  clear: { slow: 'atlasClearSlow', steady: 'atlasClearSteady', fast: 'atlasClearFast' },
  survival: { fragile: 'atlasFragile', steady: 'atlasSteady', sturdy: 'atlasSturdy' },
  company: { solo: 'atlasSolo', group: 'atlasGroup' }
} as const satisfies Record<AtlasTrait, Record<string, TextKey>>

export const TRAIT_NAMES: Record<AtlasTrait, TextKey> = {
  damage: 'atlasAskDamage',
  defence: 'atlasAskDefence',
  clear: 'atlasAskClear',
  survival: 'atlasAskSurvival',
  company: 'atlasAskCompany'
}

/** The rules' reasons in one line. */
export function useWhyWords(): (why: readonly AtlasWhy[]) => string {
  const { t } = useText()
  return useMemo(() => {
    const words = (one: AtlasWhy): string => {
      const names: Partial<Record<string, TextKey>> =
        one.rule === 'goal' ? GOAL_WORDS : (TRAIT_WORDS[one.rule] ?? {})
      const key = Object.hasOwn(names, one.value) ? names[one.value] : undefined
      const label = one.rule === 'goal' ? 'atlasYourGoal' : TRAIT_NAMES[one.rule]
      return key ? `${t(label)} (${t(key)})` : ''
    }
    return (why) => why.map(words).filter(Boolean).join(' · ')
  }, [t])
}

const LEFT_OUT: Record<AtlasLeftOut['rule'], TextKey> = {
  goal: 'atlasOutGoal',
  damage: 'atlasOutDamage',
  defence: 'atlasOutDefence',
  clear: 'atlasOutClear',
  survival: 'atlasOutSurvival',
  company: 'atlasOutCompany',
  option: 'atlasOutOption',
  path: 'atlasNoPath',
  placed: 'atlasOutPlaced',
  joined: 'atlasOutJoined',
  points: 'atlasOutPoints'
}

export function useLeftOutWords(): (why: AtlasLeftOut) => string {
  const { t } = useText()
  return (why) => t(LEFT_OUT[why.rule], { n: why.rule === 'points' ? why.needs : 0 })
}
