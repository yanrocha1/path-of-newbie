import type { AffixMod } from './portuguese-affix'

/** The least and the most a shown number can be; "!" is any but that one. */
export type Limit = readonly [least: number | '!' | null, most: number | null] | null

/** Where each of two English sentences with the same translation is found. */
export type Whereabouts = {
  readonly classes: readonly string[]
  readonly uniques: readonly string[]
  readonly rune: boolean
}

export type Names = Readonly<Record<string, string | readonly string[]>>
export type Base = readonly [
  name: string,
  itemClass: string,
  level: number,
  str: number,
  dex: number,
  int: number
]

/** Written by config/scripts/poe2/generate-item-language.mjs from the game's own files. More than one
 *  English text for the same translated one is always kept, never chosen there. */
export type PortugueseItems = {
  readonly version: string
  readonly classes: Names
  readonly bases: Readonly<Record<string, string | readonly Base[]>>
  readonly uniques: Names
  readonly skills: Names
  readonly supports: Names
  readonly points: Names
  /** Currency, essences, runes and the rest that comes in piles. */
  readonly stacks: Names
  readonly affixes: Names
  /** Mods the game left without a line in Portuguese: the shape of the last one it wrote, and the
   *  uniques that may have it. */
  readonly halves: readonly (readonly [shape: string, uniques: readonly string[]])[]
  /** Of the English names that share a translation. */
  readonly affixMods: Readonly<Record<string, readonly AffixMod[]>>
  /** `{name}` is the name of something, or another whole sentence. */
  readonly phrases: readonly (readonly [
    translated: string,
    english: string,
    inside: 'line' | 'skills' | 'supports' | 'points'
  ])[]
  readonly lines: readonly (readonly [
    translated: string,
    english: string | null,
    limits?: readonly (readonly Limit[])[],
    where?: Whereabouts
  ])[]
}

export const own = <T>(names: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(names, key) ? names[key] : undefined

/** The only English name, or null: which of two it is, the text does not say. */
export function only(names: Names, said: string): string | null {
  const found = own(names, said)
  return typeof found === 'string' ? found : null
}
