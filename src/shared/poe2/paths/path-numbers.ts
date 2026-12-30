import type { UnknownDamage } from '../engine/herald-estimate'

/** The numbers of a build, in the order the screens and the AI read them. */
export const TABLE_NUMBERS = [
  'total_dps',
  'main_skill_dps',
  'life',
  'energy_shield',
  'effective_life',
  'mana',
  'spirit_left',
  'max_physical_hit',
  'max_fire_hit',
  'max_cold_hit',
  'max_lightning_hit',
  'max_chaos_hit',
  'fire_resistance',
  'cold_resistance',
  'lightning_resistance',
  'chaos_resistance',
  'strength',
  'dexterity',
  'intelligence'
] as const
export type TableNumber = (typeof TABLE_NUMBERS)[number]

/** Null: the engine did not calculate it, which is never zero. */
export type TableValues = Readonly<Record<TableNumber, number | null>>

/** Whose the numbers are: of a build, of the person as the app knows them, or of one begun here. */
export const NUMBERS_OF = ['build', 'person', 'new'] as const
export type NumbersOf = (typeof NUMBERS_OF)[number]

/** Whose damage the total adds up. `mixed`: the player's own skills and those of the minions. */
export const DAMAGE_FROM = ['player', 'minion', 'mixed'] as const
export type DamageFrom = (typeof DAMAGE_FROM)[number]

/** One build as the engine measured it. The AI's table, the card of a path and the comparison of two of
 *  them all have this one. */
export type PathNumbers = {
  readonly of: NumbersOf
  readonly name: string
  /** What the AI calls it to go on from there; empty for the one it began from. */
  readonly draft: string
  readonly level: number | null
  /** What the elemental resistances already lose, as 60; null when it is not known. */
  readonly penalty: number | null
  /** The skill `main_skill_dps` is of, and whose damage it is: a minion's is of one of them. */
  readonly skill: string
  readonly damageFrom: 'player' | 'minion'
  /** Null when no skill counts in the total. */
  readonly totalFrom: DamageFrom | null
  /** Chaos damage does nothing to it. */
  readonly chaosImmune: boolean
  /** The damage is the app's own estimate of an explosion the engine does not count. */
  readonly isEstimate?: true
  /** Why there is no damage, when the engine cannot give one. */
  readonly unknownDamage?: UnknownDamage
  /** The gems and the places with something the engine does not know, so no number counts them. */
  readonly notCounted: readonly string[]
  readonly values: TableValues
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}
const known = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

const LONGEST = 80
const text = (value: unknown): string => (typeof value === 'string' ? value.slice(0, LONGEST) : '')
const MOST_NOT_COUNTED = 40

/** The same out of a file: a field of any other kind counts as not calculated. Null for what has no
 *  number at all. */
export function pathNumbersIn(value: unknown): PathNumbers | null {
  const from = record(value)
  const values = record(from.values)
  const numbers: PathNumbers = {
    of: NUMBERS_OF.find((one) => one === from.of) ?? 'build',
    name: text(from.name),
    draft: text(from.draft),
    level: known(from.level),
    penalty: known(from.penalty),
    skill: text(from.skill),
    damageFrom: from.damageFrom === 'minion' ? 'minion' : 'player',
    totalFrom: DAMAGE_FROM.find((one) => one === from.totalFrom) ?? null,
    chaosImmune: from.chaosImmune === true,
    ...(from.isEstimate === true && { isEstimate: true }),
    ...((from.unknownDamage === 'stored' || from.unknownDamage === 'zero') && {
      unknownDamage: from.unknownDamage
    }),
    notCounted: (Array.isArray(from.notCounted) ? from.notCounted : [])
      .slice(0, MOST_NOT_COUNTED)
      .map(text)
      .filter(Boolean),
    values: Object.fromEntries(TABLE_NUMBERS.map((id) => [id, known(values[id])])) as Record<
      TableNumber,
      number | null
    >
  }
  return TABLE_NUMBERS.some((id) => numbers.values[id] !== null) ? numbers : null
}
