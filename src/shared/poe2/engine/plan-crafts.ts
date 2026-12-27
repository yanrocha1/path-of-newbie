import type { Poe2UpgradeGain } from './upgrade-values'

/** One rune, soul core or idol in one socket of what is worn there, or of the plan's new piece. */
export type Poe2PlanRune = {
  readonly slot: string
  /** 1-based, as in the file. */
  readonly socket: number
  readonly rune: string
}

/** A passive the amulet can be anointed with, by what it changes in the main skill alone. */
export type Poe2AnointValue = {
  readonly name: string
  readonly stats: readonly string[]
  /** The distilled emotions it takes, in the game's English. */
  readonly recipe: readonly string[]
  readonly gain: Poe2UpgradeGain
}

export type Poe2PlannedRune = {
  readonly slot: string
  readonly socket: number
  /** The one that is there today and is destroyed; null for an empty socket. */
  readonly out: string | null
  readonly in: string
  readonly lines: readonly string[]
  /** What the whole plan would lose without it. */
  readonly share: number
}

export type Poe2PlannedAnoint = {
  /** What the amulet has today; null when it has none. */
  readonly out: string | null
  readonly in: string
  readonly stats: readonly string[]
  readonly recipe: readonly string[]
  readonly share: number
}
