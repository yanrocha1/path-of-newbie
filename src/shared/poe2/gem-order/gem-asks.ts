import type { ItemKind } from '../build/item-kinds'
import asks from './gem-asks.json'

const NEEDS: Readonly<Record<string, string>> = asks.needs
const SPIRIT: Readonly<Record<string, number | readonly (number | null)[]>> = asks.spirit
const GIVEN: Readonly<Record<string, Readonly<Record<string, number>>>> = asks.given

/** "Spectre: Some Monster" is in the lists as "Spectre: {0}". */
const inList = <T>(list: Readonly<Record<string, T>>, name: string): T | undefined =>
  list[name] ?? list[name.replace(/: .+$/, ': {0}')]

export type SpiritKind = 'buff' | 'herald' | 'minion' | 'companion' | 'meta' | 'banner'
const KIND_OF: Readonly<Record<string, readonly string[]>> = asks.kinds
const EACH: Readonly<Record<string, readonly (string | number)[]>> = asks.keepsEach
const EFFICIENT: Readonly<Record<string, number>> = asks.efficient
const LESS: Readonly<Record<string, number>> = asks.less

export const spiritKinds = (gem: string): readonly string[] => inList(KIND_OF, gem) ?? []

/** What a gem keeps for each one of a kind inside it, as a Blasphemy for its curses. */
export function spiritForEach(gem: string): { spirit: number; of: string } | null {
  const [spirit, of] = EACH[gem] ?? []
  return spirit === undefined ? null : { spirit: Number(spirit), of: String(of) }
}
/** Percent of reservation efficiency a gem has by itself, with all the quality one can give it. */
export const efficiencyOf = (gem: string): number => inList(EFFICIENT, gem) ?? 0
/** Percent less of Spirit a skill keeps with this support. */
export const lessWith = (support: string): number => LESS[support] ?? 0

/** The Spirit it keeps at this level of the gem, or the least it ever does when nobody says one. */
export function spiritOf(gem: string, level: number | null): number {
  const said = inList(SPIRIT, gem) ?? 0
  if (typeof said === 'number') {
    return said
  }
  const all = said.flatMap((one) => one ?? [])
  return (level === null ? null : said[level - 1]) ?? Math.min(...all)
}

/** Moves whoever uses it, and only hits by the way. */
export const movesAway = (gem: string): boolean => gem in asks.moves

/** The points of an ascendancy that give the gem, and how many points it takes to reach each. */
export const pointsGiving = (gem: string): readonly (readonly [id: number, cost: number])[] =>
  Object.entries(GIVEN[gem] ?? {}).map(([id, cost]) => [Number(id), cost])

const MELEE: readonly ItemKind[] = [
  'claw',
  'dagger',
  'flail',
  'axe',
  'twoHandAxe',
  'mace',
  'twoHandMace',
  'sword',
  'twoHandSword',
  'quarterstaff',
  'spear'
]
const MARTIAL: readonly ItemKind[] = [...MELEE, 'bow', 'crossbow']
const KINDS: Readonly<Record<string, readonly ItemKind[]>> = {
  'Any Martial Weapon': [...MARTIAL, 'talisman'],
  'Any Melee Martial Weapon': [...MELEE, 'talisman'],
  'Any non-Talisman Martial Weapon': MARTIAL,
  'Any non-Talisman Melee Martial Weapon': MELEE,
  'Any Shield': ['shield', 'buckler'],
  'Armoured Shield': ['shield'],
  Bow: ['bow'],
  Buckler: ['buckler'],
  Crossbow: ['crossbow'],
  Dagger: ['dagger'],
  'Dagger & Parrying Shield': ['dagger'],
  'Dual Daggers': ['dagger'],
  'Dual Swords': ['sword'],
  'One Hand Mace': ['mace'],
  'One Hand Sword': ['sword'],
  Quarterstaff: ['quarterstaff'],
  Spear: ['spear'],
  Talisman: ['talisman'],
  Targe: ['shield'],
  'Two Hand Mace': ['twoHandMace'],
  'Two Hand Sword': ['twoHandSword']
}

export type WeaponAsked = {
  /** In the game's words, as its gem says it. */
  readonly names: readonly string[]
  readonly kinds: ReadonlySet<ItemKind>
}

/** The weapon or shield the gem does not work without; null when it goes with empty hands too, or when
 *  the list says something else. */
export function weaponFor(gem: string): WeaponAsked | null {
  const names = inList(NEEDS, gem)?.split(', ') ?? []
  const kinds = names.map((name) => KINDS[name])
  return names.length > 0 && kinds.every((one) => one !== undefined)
    ? { names, kinds: new Set(kinds.flat()) }
    : null
}
