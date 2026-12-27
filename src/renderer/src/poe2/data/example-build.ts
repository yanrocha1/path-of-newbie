import type { StatId } from '../../../../shared/poe2/highlight-targets'
import type { MoreNumbers } from '../build/more-numbers'
import type { Localized } from '../i18n/use-text'
import type { ImageName } from '../shell/item-images'

export type CharacterStats = Readonly<Record<StatId, number>> & { level: number }

export type BuildGem = {
  /** Its id in the conversation's marks. */
  id: string
  name: string
  image: ImageName
  level: number
  quality: number
  supports: readonly { name: string; image: ImageName }[]
}

/** Example data: replaced by the build engine. */
export const EXAMPLE_CHARACTER = {
  name: { pt: 'SeuPersonagem', en: 'YourCharacter' } satisfies Localized,
  className: 'Witch',
  ascendancy: 'Lich',
  stats: {
    level: 69,
    life: 1240,
    shield: 2860,
    damage: 12000,
    fire: 75,
    cold: 75,
    lightning: 72,
    chaos: 18
  } satisfies CharacterStats,
  more: {
    mana: 780,
    spirit: { free: 20, all: 100 },
    attributes: { strength: 62, dexterity: 71, intelligence: 268 },
    short: [],
    effectiveLife: 6900,
    limits: {
      fire: { max: 75, over: 4 },
      cold: { max: 75, over: 0 },
      lightning: { max: 75, over: 0 },
      chaos: { max: 75, over: 0 }
    }
  } satisfies MoreNumbers,
  treePoints: [88, 109]
} as const

export const EXAMPLE_GEMS: readonly BuildGem[] = [
  {
    id: 'essence-drain',
    name: 'Essence Drain',
    image: 'Essence_Drain',
    level: 16,
    quality: 18,
    supports: [
      { name: 'Controlled Destruction', image: 'Controlled_Destruction' },
      { name: 'Chaos Attunement', image: 'Chaos_Attunement' }
    ]
  },
  {
    id: 'contagion',
    name: 'Contagion',
    image: 'Contagion',
    level: 16,
    quality: 16,
    supports: [
      { name: 'Magnified Area II', image: 'Magnified_Area_II' },
      { name: 'Prolonged Duration II', image: 'Prolonged_Duration_II' }
    ]
  },
  {
    id: 'despair',
    name: 'Despair',
    image: 'Despair',
    level: 15,
    quality: 12,
    supports: [
      { name: 'Heightened Curse', image: 'Heightened_Curse' },
      { name: 'Rapid Casting II', image: 'Rapid_Casting_II' }
    ]
  },
  {
    id: 'withering-presence',
    name: 'Withering Presence',
    image: 'Withering_Presence',
    level: 15,
    quality: 10,
    supports: []
  },
  {
    id: 'convalescence',
    name: 'Convalescence',
    image: 'Convalescence',
    level: 14,
    quality: 8,
    supports: [{ name: 'Second Wind III', image: 'Second_Wind_III' }]
  }
]
