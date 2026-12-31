import type { AdLine } from '../trade-tools/trade-ad'
import { readLine } from './trade-stats'
import type { HeaderNumbers } from './waystone-header'

/** The site's own numbers of a piece, with 20 of quality. */
export const SHOWN_BY_SITE = ['ar', 'ev', 'es', 'pdps', 'dps'] as const
export type ShownBySite = (typeof SHOWN_BY_SITE)[number]

/** Not the maximum of one, which is another mod and far rarer. */
const RESISTANCES =
  /^#% to (all elemental|(?:fire|cold|lightning|chaos)(?: and (?:fire|cold|lightning|chaos))*) resistances?$/
export const ALL_RESISTANCES = 'pseudo.pseudo_total_elemental_resistance'

/** What a line gives of fire, cold and lightning resistance together; zero for any other line. */
export function resistanceIn(line: string): number {
  const { shape, numbers } = readLine(line)
  const kinds = RESISTANCES.exec(shape)?.[1] ?? ''
  const many = kinds === 'all elemental' ? 3 : (kinds.match(/fire|cold|lightning/g) ?? []).length
  return many * (numbers[0] ?? 0)
}

/** What a thing for sale gives, by the words of each line and by the site's name of it. */
export type AdValues = Readonly<Record<string, number>>

/** Whoever buys puts their own runes, so those are no part of it. */
const NOT_ITS_OWN: readonly string[] = ['rune', 'enchant']
/** The site has the same line under another kind when it was made in another way. */
const asExplicit = (stat: string): string => stat.replace(/^[a-z]+\./, 'explicit.')

/** What the base gives counts apart from the item's own line of the same words. */
export const keyOfImplicit = (shape: string): string => `implicit ${shape}`

export function adValues(
  lines: readonly Pick<AdLine, 'text' | 'kind' | 'stat'>[],
  shown: Partial<Readonly<Record<ShownBySite, number>>> & HeaderNumbers
): AdValues {
  const values = new Map<string, number>()
  const add = (key: string, value: number): void => {
    values.set(key, (values.get(key) ?? 0) + value)
  }
  for (const { text, kind, stat } of lines.filter((one) => !NOT_ITS_OWN.includes(one.kind))) {
    for (const line of text.split('\n')) {
      const resistance = resistanceIn(line)
      if (resistance > 0) {
        add(ALL_RESISTANCES, resistance)
      }
      const { shape, numbers } = readLine(line)
      const value = numbers.reduce((sum, one) => sum + one, 0) / (numbers.length || 1)
      const isOfBase = kind === 'implicit'
      add(isOfBase ? keyOfImplicit(shape) : shape, value)
      // Of a line in two parts the site has one name, and no telling which part it is of.
      if (stat && !text.includes('\n')) {
        add(isOfBase ? stat : asExplicit(stat), value)
      }
    }
  }
  return { ...Object.fromEntries(values), ...shown }
}
