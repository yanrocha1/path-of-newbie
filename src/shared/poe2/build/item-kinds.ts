import { officialBase } from './game-names'
import kinds from './item-types.json'

export type ItemKind = keyof typeof kinds

const KIND_OF: ReadonlyMap<string, ItemKind> = new Map(
  Object.entries(kinds).flatMap(([kind, bases]) =>
    bases.map((base) => [base, kind as ItemKind] as const)
  )
)

/** What kind of piece a base is, or null when the game's list does not have it. */
export function itemKind(base: string): ItemKind | null {
  const known = KIND_OF.get(base) ?? KIND_OF.get(officialBase(base) ?? '')
  return known ?? null
}
