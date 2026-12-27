export const ATLAS_GOALS = ['currency', 'gear', 'experience', 'bosses', 'safety'] as const
export const ATLAS_DAMAGE = ['physical', 'fire', 'cold', 'lightning', 'chaos'] as const
export const ATLAS_DEFENCE = ['armour', 'evasion', 'energy-shield'] as const
/** These two go from least to most: a stretch asks for at least one of them. */
export const ATLAS_CLEAR = ['slow', 'steady', 'fast'] as const
export const ATLAS_SURVIVAL = ['fragile', 'steady', 'sturdy'] as const
export const ATLAS_COMPANY = ['solo', 'group'] as const

export type AtlasGoal = (typeof ATLAS_GOALS)[number]
export type AtlasDamage = (typeof ATLAS_DAMAGE)[number]
export type AtlasDefence = (typeof ATLAS_DEFENCE)[number]
export type AtlasClear = (typeof ATLAS_CLEAR)[number]
export type AtlasSurvival = (typeof ATLAS_SURVIVAL)[number]
export type AtlasCompany = (typeof ATLAS_COMPANY)[number]

/** Null is "I do not know": the rules never fill it in by themselves. */
export type AtlasBuildProfile = {
  readonly damage: AtlasDamage | null
  readonly defence: AtlasDefence | null
  readonly clear: AtlasClear | null
  readonly survival: AtlasSurvival | null
  readonly company: AtlasCompany | null
}

export type AtlasTrait = keyof AtlasBuildProfile
export const ATLAS_TRAITS: readonly AtlasTrait[] = [
  'damage',
  'defence',
  'clear',
  'survival',
  'company'
]

/** Whom a stretch is for, written by who made the package. What is left out is not asked for. */
export type AtlasBuildFit = {
  readonly goals: readonly AtlasGoal[]
  readonly damage?: readonly AtlasDamage[]
  readonly defence?: readonly AtlasDefence[]
  readonly clear?: AtlasClear
  readonly survival?: AtlasSurvival
  readonly company?: AtlasCompany
}

/** A reason of the rules, told in the app's language by the screen. */
export type AtlasWhy =
  | { readonly rule: 'goal'; readonly value: AtlasGoal }
  | { readonly rule: 'damage'; readonly value: AtlasDamage }
  | { readonly rule: 'defence'; readonly value: AtlasDefence }
  | { readonly rule: 'clear'; readonly value: AtlasClear }
  | { readonly rule: 'survival'; readonly value: AtlasSurvival }
  | { readonly rule: 'company'; readonly value: AtlasCompany }
