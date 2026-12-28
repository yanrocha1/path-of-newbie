import file from '../../../../config/scripts/poe2/atlas-options/recommended.json'

// The order to fill the main Atlas tree in, and what to pick in each of its choice points. It is
// opinion, not data of the game, and lives whole in that file: when the game changes, only it does. A
// name the app's Atlas does not have is skipped, and a test tells which.

export const RECOMMENDED_VERSION = '1.0'

type Said = { readonly en: string; readonly pt: string }

export type RecommendedChoice = {
  /** As the English Atlas writes it. */
  readonly name: string
  /** The number the game shows, from 1. Null when it depends on who plays. */
  readonly pick: number | null
  readonly why: Said
  /** For who already clears maps without dying. */
  readonly strong?: { readonly pick: number; readonly why: Said }
  /** What each option gives, in English: the one worth the most now. Null is not compared. */
  readonly byPrice?: { readonly of: readonly (readonly string[] | null)[] }
  /** The option of the attribute most of the build's gear is of. */
  readonly byAttribute?: {
    readonly strength: number
    readonly dexterity: number
    readonly intelligence: number
  }
  /** The points that go with each option: the one whose points the person has. */
  readonly byTaken?: { readonly of: readonly (readonly string[])[] }
  readonly anyIsFine?: boolean
}

/** Names, as the English Atlas writes them. */
export const RECOMMENDED_MAIN: readonly string[] = file.order

/** By the id of the point. */
export const RECOMMENDED_CHOICES: Readonly<Record<string, RecommendedChoice>> = file.points

/** The last one the game opens: no way to another point goes through it while there is any other. */
export const OPENS_LAST: readonly string[] = ['Divine Power']
