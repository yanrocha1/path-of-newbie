import type { ItemKind } from '../build/item-kinds'
import { HEADER_NAMES, WAYSTONE_HEADER, type HeaderName } from '../trade/waystone-header'

/** What the player is short of, by the site's names. */
export const MOST_OF = {
  max_level: 'lvl',
  max_strength: 'str',
  max_dexterity: 'dex',
  max_intelligence: 'int'
} as const
export const LEAST_OF = {
  min_armour: 'ar',
  min_evasion: 'ev',
  min_energy_shield: 'es',
  min_block: 'block',
  min_spirit: 'spirit',
  min_damage_per_second: 'dps',
  min_physical_damage_per_second: 'pdps',
  min_rune_sockets: 'rune_sockets'
} as const
/** Asked for each in its own way. */
export const OTHER_NUMBERS = ['tier', 'min_gem_level', 'min_uses', 'min_quality'] as const
export type WaystoneField = (typeof WAYSTONE_HEADER)[HeaderName]['field']
export const WAYSTONE_FIELDS: readonly WaystoneField[] = HEADER_NAMES.map(
  (name) => WAYSTONE_HEADER[name].field
)
type NumberField =
  | keyof typeof MOST_OF
  | keyof typeof LEAST_OF
  | (typeof OTHER_NUMBERS)[number]
  | WaystoneField
export type AskedNumbers = Readonly<Partial<Record<NumberField, number>>>

/** No base of these asks for an attribute, and the site finds none of them when told the most it may ask
 *  for. What a rune in one asks is seen in the ad. */
const WITHOUT_ATTRIBUTES: ReadonlySet<ItemKind | null> = new Set<ItemKind>([
  'ring',
  'amulet',
  'belt',
  'quiver',
  'charm',
  'jewel',
  'lifeFlask',
  'manaFlask'
])

export const byName = (
  numbers: AskedNumbers,
  names: Readonly<Partial<Record<NumberField, string>>>,
  end: 'min' | 'max'
): Record<string, { readonly min?: number; readonly max?: number }> =>
  Object.fromEntries(
    Object.entries(names).flatMap(([field, name]) => {
      const value = numbers[field as NumberField]
      return value === undefined ? [] : [[name, { [end]: value }]]
    })
  )

export const mostOf = (kind: ItemKind | null): Readonly<Partial<typeof MOST_OF>> =>
  kind === 'jewel' ? {} : WITHOUT_ATTRIBUTES.has(kind) ? { max_level: MOST_OF.max_level } : MOST_OF
