import type { Poe2Attribute } from './item-mod-values'

/** What a gem, a piece or a skill may ask for, and somebody may be short of. */
export type Poe2Need = Poe2Attribute | 'spirit'
export type Poe2Attributes = Readonly<Record<Poe2Attribute, number>>

/** A skill that keeps Spirit while it is on. Only a gem can be turned off. */
export type Poe2SpiritSkill = {
  readonly name: string
  readonly from: number
  readonly spirit: number
  readonly isGem: boolean
}

/** What one stage of a build asks, level by level, and what whoever is in the engine has for it. */
export type Poe2BuildAsks = {
  /** False when something there changes how requirements count: then no attribute is said to lack. */
  readonly plain: boolean
  /** `from`: the first level of the character that can use it. One step for each level of the gem. */
  readonly gems: readonly {
    readonly name: string
    readonly from: number
    readonly steps: readonly (Poe2Attributes & { readonly from: number })[]
  }[]
  /** Each support asks a little of its own attribute, and the game adds them up. */
  readonly supports: readonly {
    readonly name: string
    readonly from: number
    readonly attribute: Poe2Attribute | null
  }[]
  readonly pieces: readonly (Poe2Attributes & { readonly slot: string; readonly from: number })[]
  /** The points of the tree that give an attribute. */
  readonly points: readonly (Poe2Attributes & { readonly id: number })[]
  readonly has: Readonly<Record<Poe2Need, number>>
  /** Of all the skills together, and of each one that keeps some. */
  readonly spiritAsked: number
  readonly spiritOf: readonly Poe2SpiritSkill[]
  /** Spirit of the fixed campaign rewards that are not counted in `has`. */
  readonly spiritToCome: number
}
