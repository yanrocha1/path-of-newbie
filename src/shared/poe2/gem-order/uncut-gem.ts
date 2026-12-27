import type { GameLanguage } from '../game-language'
import { skillFacts, supportFacts, supportsOfFamilies, type GemSource } from './gem-facts'

// Which uncut gem gives each gem: the hint, the Build tab and the AI all read it here.

export type UncutKind = 'skill' | 'support' | 'spirit'
export type UncutGem = { readonly kind: UncutKind; readonly level: number }

/** The levels only Spirit gems have; `gem-records.mjs` stops when the game's data changes that. */
const SPIRIT_LEVELS: readonly number[] = [4, 8, 14]

/** The Portuguese ones are the game's own names for each kind, for one gem. */
const NAMES: Readonly<Record<GameLanguage, Readonly<Record<UncutKind, string>>>> = {
  en: { skill: 'Uncut Skill Gem', support: 'Uncut Support Gem', spirit: 'Uncut Spirit Gem' },
  pt: {
    skill: 'Gema de Habilidade Bruta',
    support: 'Gema de Reforço Bruta',
    spirit: 'Gema Espiritual Bruta'
  }
}

export const uncutName = ({ kind }: UncutGem, language: GameLanguage): string =>
  NAMES[language][kind]

/** The lowest uncut gem that gives this one; null when none does, or the data does not have it. */
export function uncutOf(name: string): UncutGem | null {
  const support = supportFacts(name)
  if (support) {
    return support.uncut === null ? null : { kind: 'support', level: support.uncut }
  }
  const level = skillFacts(name)?.uncut ?? null
  return level === null ? null : { kind: SPIRIT_LEVELS.includes(level) ? 'spirit' : 'skill', level }
}

/** Where a gem no uncut gem gives comes from, when the game's data says it. */
export function knownSource(name: string): Exclude<GemSource, 'other'> | null {
  const source = supportFacts(name) ? null : (skillFacts(name)?.source ?? null)
  return source === 'other' ? null : source
}

export type FamilyGem = { readonly name: string; readonly level: number | null }

/** The supports of the same family, this one among them, by the level of their uncut gem; those with
 *  none go last. Empty for one that is alone. */
export function familyOf(name: string): readonly FamilyGem[] {
  const families = supportFacts(name)?.families ?? []
  const all = supportsOfFamilies(families)
    .map((one) => ({ name: one, level: supportFacts(one)?.uncut ?? null }))
    .toSorted(
      (one, other) =>
        (one.level ?? Infinity) - (other.level ?? Infinity) || (one.name < other.name ? -1 : 1)
    )
  return all.length > 1 ? all : []
}

const NUMERAL = /^(.+) (I|II|III|IV|V)$/

/** "II" for a gem that only differs by its number from the one it is shown beside. The whole name in a
 *  family with other numbers, where "II" would be of nobody knows which. */
export function shortInFamily(name: string, beside: string): string | null {
  const numbered = familyOf(beside).flatMap((one) => NUMERAL.exec(one.name)?.[1] ?? [])
  const [, own, numeral] = NUMERAL.exec(name) ?? []
  const isAlone = new Set(numbered).size === 1
  return isAlone && own === NUMERAL.exec(beside)?.[1] ? (numeral ?? null) : null
}
