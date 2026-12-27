import type { Poe2PhaseReading } from './upgrade-values'

export type Poe2ItemModValuesRequest = {
  readonly slot: string
  /** Where the previous part stopped, 1-based. */
  readonly cursor: number
}

/** One mod alone on an empty piece of the same base, measured by PoB2. */
export type Poe2ItemModValue = {
  /** Trade-site ids of the same mod: explicit first, then fractured, crafted or desecrated. */
  readonly ids: readonly string[]
  /** The trade site's own English text, with # for the number. */
  readonly text: string
  /** Some mods, such as rarity of items found, exist as either one. */
  readonly affix: 'prefix' | 'suffix' | 'both'
  /** Only on rings and belts made in the Breach's Genesis Tree, never on a common one. */
  readonly onlyFromBreach: boolean
  /** The roll that was measured, and the one to ask for. */
  readonly value: number
  /** The roll on the piece the person wears; null when it lacks this mod. */
  readonly worn: number | null
  /** Gain as a fraction (0.12 = +12%); null when the build has nothing to compare with. */
  readonly damage: number | null
  readonly toughness: number | null
}

export type Poe2Element = 'fire' | 'cold' | 'lightning' | 'chaos'
export type Poe2Attribute = 'str' | 'dex' | 'int'

/** What the build would lack without the worn piece: the least a new one must bring. */
export type Poe2ItemShortfall = {
  readonly resistances: Readonly<Record<Poe2Element, number>>
  readonly attributes: Readonly<Record<Poe2Attribute, number>>
  readonly spirit: number
}

/** Numbers printed on the worn piece, without its runes. */
export type Poe2ItemProperties = {
  readonly armour: number | null
  readonly evasion: number | null
  readonly energyShield: number | null
  readonly spirit: number | null
  readonly damagePerSecond: number | null
  /** How many runes it holds: the numbers assume the same ones go into the new piece. */
  readonly runes: number
}

export type Poe2ItemModValues = {
  readonly slot: string
  /** The trade site's category, such as "armour.helmet". */
  readonly category: string
  /** The base's name when the base itself grants a skill, which another base would not. */
  readonly grantingBase: string | null
  /** The share of the damage that skill accounts for, from 0 to 1. */
  readonly grantedDamage: number
  readonly level: number
  /** Whether damage counts every skill the person included, or only the main one. */
  readonly measured: 'included-skills' | 'main-skill'
  readonly mainSkill: string
  readonly keep: Poe2ItemShortfall
  /** What the whole worn piece adds, including effects no single mod explains, as in a unique. */
  readonly wornGain: { readonly damage: number | null; readonly toughness: number | null }
  readonly properties: Poe2ItemProperties
  readonly mods: readonly Poe2ItemModValue[]
}

export type Poe2ItemModValuesResult = Poe2PhaseReading<Poe2ItemModValues>
