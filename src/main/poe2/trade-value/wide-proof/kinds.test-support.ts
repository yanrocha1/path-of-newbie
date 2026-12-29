import type { Priced } from './fair-price.test-support'
import { BASES, fits, MODS, type Base, type Mod, type Unique } from './game-data.test-support'
import { RELIC_MODS, RELICS, TABLET_MODS, TABLETS, WAYSTONE_MODS } from './unworn-mods.test-support'

const digits = (said: string): number => said.split('.')[1]?.length ?? 0
/** Each number of the line as the game shows it, and the range it came from. */
export function numbersOf(
  text: string,
  at: number
): readonly { readonly said: string; readonly range: string | null }[] {
  return [...text.matchAll(/\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g)].map(
    ([whole, low, high]) =>
      low === undefined
        ? { said: whole, range: null }
        : {
            said: (Number(low) + (Number(high) - Number(low)) * at).toFixed(
              Math.max(digits(low), digits(high))
            ),
            range: `${low}-${high}`
          }
  )
}
/** "Has 1 Charm Slot", and "Has 2 Charm Slots". */
export const inPlural = (text: string, at: number): string =>
  /^Has \S+ Charm Slot$/.test(text) && numbersOf(text, at)[0].said !== '1' ? `${text}s` : text
export const rolled = (written: string, at: number): string => {
  const text = inPlural(written, at)
  const said = numbersOf(text, at)[Symbol.iterator]()
  return text.replaceAll(
    /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g,
    () => said.next().value!.said
  )
}
export const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, one) => sum + one, 0) / values.length
export const valueOf = (text: string, at: number): number =>
  mean(numbersOf(text, at).map(({ said }) => Number(said)))
const middleOf = (mod: Mod): number => mean(mod.lines.map(({ text }) => valueOf(text, 1)))

export type Made = 'explicit' | 'fractured' | 'crafted' | 'desecrated'
export type Affix = {
  readonly mod: Mod
  /** 1 is the best of the family. */
  readonly tier: number
  /** Where in its range, from 0 to 1. */
  readonly at: number
  readonly made: Made
}
export type Rarity = Priced['rarity']
export type Piece = {
  readonly kind: string
  readonly base: Base
  readonly rarity: Rarity
  readonly unique?: Unique
  readonly affixes: readonly Affix[]
  readonly implicitAt: number
  readonly corruption?: Affix
  readonly rune?: number
  readonly sockets: number
  readonly quality: number
  readonly itemLevel: number
  readonly isCorrupted: boolean
  readonly isUnidentified: boolean
  readonly isSanctified?: boolean
  /** Of a waystone, above its lines; of a tablet, how many uses. */
  readonly header: Readonly<Record<string, number>>
}

export type Kind = {
  readonly id: string
  readonly itemClass: string
  readonly category: string
  readonly bases: readonly Base[]
  readonly file: Mod['file']
}
const isTwoHanded = (base: Base): boolean => base.type.startsWith('Two Hand')
const worn = (
  id: string,
  itemClass: string,
  category: string,
  is: (base: Base) => boolean,
  file: Mod['file'] = 'Item'
): Kind => ({ id, itemClass, category, bases: BASES.filter(is), file })
const of =
  (...files: readonly string[]) =>
  (base: Base): boolean =>
    files.includes(base.file)
const pretendBase = (name: string, file: string, implicits: readonly string[] = []): Base => ({
  name,
  file,
  type: file,
  sub: '',
  tags: new Set([file]),
  implicits,
  weapon: {},
  armour: {},
  flask: {},
  charm: {},
  charmGives: [],
  spirit: 0,
  requires: {}
})
const unworn = (id: string, itemClass: string, category: string, bases: readonly Base[]): Kind => ({
  id,
  itemClass,
  category,
  bases,
  file: 'Item'
})

export const KINDS: readonly Kind[] = [
  worn('wand', 'Wands', 'weapon.wand', of('wand')),
  worn('staff', 'Staves', 'weapon.staff', of('staff')),
  worn('quarterstaff', 'Quarterstaves', 'weapon.warstaff', of('quarterstaff')),
  worn('sceptre', 'Sceptres', 'weapon.sceptre', of('sceptre')),
  worn('bow', 'Bows', 'weapon.bow', of('bow')),
  worn('crossbow', 'Crossbows', 'weapon.crossbow', of('crossbow')),
  worn('spear', 'Spears', 'weapon.spear', of('spear')),
  worn('flail', 'Flails', 'weapon.flail', of('flail')),
  worn('claw', 'Claws', 'weapon.claw', of('claw')),
  worn('dagger', 'Daggers', 'weapon.dagger', of('dagger')),
  worn('talisman', 'Talismans', 'weapon.talisman', of('talisman')),
  worn('trap', 'Traps', 'weapon.trap', of('traptool')),
  ...(['mace', 'axe', 'sword'] as const).flatMap((file) => {
    const name = `${file[0].toUpperCase()}${file.slice(1)}s`
    return [
      worn(
        `one-${file}`,
        `One Hand ${name}`,
        `weapon.one${file}`,
        (base) => base.file === file && !isTwoHanded(base)
      ),
      worn(
        `two-${file}`,
        `Two Hand ${name}`,
        `weapon.two${file}`,
        (base) => base.file === file && isTwoHanded(base)
      )
    ]
  }),
  worn('body', 'Body Armours', 'armour.chest', of('body')),
  worn('helmet', 'Helmets', 'armour.helmet', of('helmet')),
  worn('gloves', 'Gloves', 'armour.gloves', of('gloves')),
  worn('boots', 'Boots', 'armour.boots', of('boots')),
  worn('shield', 'Shields', 'armour.shield', of('towershield', 'targe', 'crestshield')),
  worn('buckler', 'Bucklers', 'armour.buckler', of('buckler')),
  worn('focus', 'Foci', 'armour.focus', of('focus')),
  worn('quiver', 'Quivers', 'armour.quiver', of('quiver')),
  worn('ring', 'Rings', 'accessory.ring', of('ring')),
  worn('amulet', 'Amulets', 'accessory.amulet', of('amulet')),
  worn('belt', 'Belts', 'accessory.belt', of('belt')),
  worn(
    'jewel',
    'Jewels',
    'jewel',
    (base) => base.file === 'jewel' && base.sub !== 'Radius',
    'Jewel'
  ),
  worn(
    'flask',
    'Flasks',
    'flask',
    (base) => base.file === 'flask' && base.type !== 'Charm',
    'Flask'
  ),
  worn('charm', 'Charms', 'flask', (base) => base.type === 'Charm', 'Charm'),
  unworn(
    'tablet',
    'Tablet',
    'map.tablet',
    TABLETS.map(({ base, gives }) => pretendBase(base, 'tablet', [gives]))
  ),
  unworn(
    'waystone',
    'Waystones',
    'map.waystone',
    [15, 15, 14, 8].map((tier) => pretendBase(`Waystone (Tier ${tier})`, 'waystone'))
  ),
  unworn(
    'relic',
    'Relics',
    'sanctum.relic',
    RELICS.map(({ base }) => pretendBase(base, 'relic'))
  )
]
const SHIELDS: Readonly<Record<string, string>> = {
  towershield: 'Tower Shields',
  targe: 'Targes',
  crestshield: 'Crest Shields'
}
export const kindOf = ({ kind }: Pick<Piece, 'kind'>): Kind => KINDS.find(({ id }) => id === kind)!
export const itemClassOf = ({ kind, base }: Piece): string =>
  kind === 'shield'
    ? SHIELDS[base.file]
    : kind === 'flask'
      ? `${base.sub} Flasks`
      : kindOf({ kind }).itemClass

const kept = new Map<string, readonly Mod[]>()
/** Every mod the game may put on it, but for what each base forbids by its own rule. */
export function modsFor({ kind, base }: Pick<Piece, 'kind' | 'base'>): readonly Mod[] {
  if (kind === 'tablet') {
    return TABLET_MODS.get(base.name)!
  }
  if (kind === 'waystone') {
    return WAYSTONE_MODS
  }
  if (kind === 'relic') {
    return RELIC_MODS
  }
  const { file } = kindOf({ kind })
  const key = `${file} ${[...base.tags].toSorted().join()}`
  const known = kept.get(key)
  if (known) {
    return known
  }
  const files = new Set<string>(
    file === 'Item' ? ['Item', 'Bloodmarked', 'Veiled', 'Corrupted'] : [file, 'Corrupted']
  )
  const found = MODS.filter((mod) => files.has(mod.file) && fits(mod, base.tags))
  kept.set(key, found)
  return found
}
const isPlain = ({ file, type }: Mod): boolean =>
  !['Bloodmarked', 'Veiled', 'Corrupted'].includes(file) && (type === 'Prefix' || type === 'Suffix')
/** The tiers of each family, the best first. */
const families = new WeakMap<readonly Mod[], ReadonlyMap<string, readonly Mod[]>>()
export function familiesFor(
  piece: Pick<Piece, 'kind' | 'base'>
): ReadonlyMap<string, readonly Mod[]> {
  const all = modsFor(piece)
  const known = families.get(all)
  if (known) {
    return known
  }
  const found = new Map(
    [...Map.groupBy(all.filter(isPlain), ({ type, family }) => `${type} ${family}`)].map(
      ([key, mods]) => [
        key,
        mods.toSorted((one, other) => other.level - one.level || middleOf(other) - middleOf(one))
      ]
    )
  )
  families.set(all, found)
  return found
}
