import { drawnFrom, fairPrice, type Priced, type PricedLine } from './fair-price.test-support'
import {
  BASES,
  fits,
  MODS,
  RANGE,
  shapeOf,
  UNIQUES,
  type Base,
  type Mod,
  type Unique
} from './game-data.test-support'
import { RELIC_MODS, RELICS, TABLET_MODS, TABLETS, WAYSTONE_MODS } from './unworn-mods.test-support'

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
const has = (base: Base, tag: string): boolean => base.tags.has(tag)
const isTwoHanded = (base: Base): boolean => /^Two Hand/.test(base.type)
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
export const rolled = (text: string, at: number): string => {
  const said = numbersOf(text, at)[Symbol.iterator]()
  return text.replaceAll(
    /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)|-?\d+(?:\.\d+)?/g,
    () => said.next().value!.said
  )
}
const mean = (values: readonly number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, one) => sum + one, 0) / values.length
const valueOf = (text: string, at: number): number =>
  mean(numbersOf(text, at).map(({ said }) => Number(said)))
const middleOf = (mod: Mod): number => mean(mod.lines.map(({ text }) => valueOf(text, 1)))

const bestOfLine = new Map<string, number>()
/** The best number the game gives of this line in this kind, on any base. */
function topOf(kind: string, shape: string): number {
  if (bestOfLine.size === 0) {
    KINDS.forEach((one) =>
      one.bases.forEach((base) =>
        modsFor({ kind: one.id, base }).forEach((mod) =>
          mod.lines.forEach(({ text }) => {
            const key = `${one.id} ${shapeOf(text)}`
            bestOfLine.set(key, Math.max(bestOfLine.get(key) ?? 0, valueOf(text, 1)))
          })
        )
      )
    )
  }
  return bestOfLine.get(`${kind} ${shape}`) ?? 0
}

type Totals = Readonly<Record<string, number>>
const PARTS = [
  ['ar', 'Armour', 'armour'],
  ['ev', 'Evasion', 'evasion'],
  ['es', 'EnergyShield', 'energy shield']
] as const
export type Shown = {
  readonly damage: Readonly<Record<string, readonly [number, number]>>
  readonly totals: Totals
}
const affixLines = ({
  affixes,
  corruption
}: Piece): readonly { readonly shape: string; readonly numbers: readonly number[] }[] =>
  [...affixes, ...(corruption ? [corruption] : [])].flatMap(({ mod, at }) =>
    mod.lines.map(({ text }) => ({
      shape: shapeOf(text),
      numbers: numbersOf(text, at).map(({ said }) => Number(said))
    }))
  )
/** What the game writes above the lines, with this much quality. */
export function shownOf(piece: Piece, quality = piece.quality): Shown {
  const { base, rune = 0 } = piece
  const lines = affixLines(piece)
  const more = (shape: string): number =>
    lines.filter((one) => one.shape === shape).reduce((sum, { numbers }) => sum + numbers[0], 0)
  const damage: Record<string, readonly [number, number]> = {}
  const totals: Record<string, number> = {}
  if (base.weapon.PhysicalMax) {
    totals.aps =
      Math.round(base.weapon.AttackRateBase * (100 + more('#% increased attack speed'))) / 100
    totals.crit =
      Math.round(base.weapon.CritChanceBase * (100 + more('#% increased critical hit chance'))) /
      100
    for (const element of ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos']) {
      const name = element.toLowerCase()
      const added = lines.filter(({ shape }) => shape === `adds # to # ${name} damage`)
      const times =
        element === 'Physical'
          ? (1 + (more('#% increased physical damage') + rune) / 100) * (1 + quality / 100)
          : 1
      const [low, high] = (['Min', 'Max'] as const).map((end, at) =>
        Math.round(
          ((base.weapon[element + end] ?? 0) +
            added.reduce((sum, { numbers }) => sum + numbers[at], 0)) *
            times
        )
      )
      if (high > 0) {
        damage[name] = [low, high]
      }
    }
    const each = (name: string): number => mean(damage[name] ?? [0]) * totals.aps
    totals.pdps = Math.round(each('physical') * 10) / 10
    totals.edps = Math.round((each('fire') + each('cold') + each('lightning')) * 10) / 10
    totals.cdps = Math.round(each('chaos') * 10) / 10
    totals.dps = Math.round((totals.pdps + totals.edps + totals.cdps) * 10) / 10
  }
  for (const [name, own, word] of PARTS) {
    if (base.armour[own]) {
      const percent = lines
        .filter(
          ({ shape }) =>
            /^#% increased (?:armour|evasion|energy shield)/.test(shape) &&
            !shape.includes('from') &&
            shape.includes(word)
        )
        .reduce((sum, { numbers }) => sum + numbers[0], 0)
      const flat = lines
        .filter(
          ({ shape }) =>
            shape === `# to ${word}` ||
            shape === `# to ${word} rating` ||
            shape === `# to maximum ${word}` ||
            (shape.startsWith('# to armour and evasion') && name !== 'es')
        )
        .reduce((sum, { numbers }) => sum + numbers[0], 0)
      totals[name] = Math.round(
        (base.armour[own] + flat) * (1 + (percent + rune) / 100) * (1 + quality / 100)
      )
    }
  }
  if (base.armour.BlockChance) {
    totals.block = base.armour.BlockChance
  }
  if (base.spirit) {
    totals.spirit = Math.floor(base.spirit * (1 + more('#% increased spirit') / 100))
  }
  return { damage, totals }
}

const bare = (kind: string, base: Base, affixes: readonly Affix[] = []): Piece => ({
  kind,
  base,
  rarity: 'Rare',
  affixes,
  implicitAt: 0.5,
  sockets: 0,
  quality: 0,
  itemLevel: 84,
  isCorrupted: false,
  isUnidentified: false,
  header: {}
})
const TOTAL_LINES: Readonly<Record<string, RegExp>> = {
  pdps: /^(?:#% increased physical damage|adds # to # physical damage|#% increased attack speed)$/,
  ar: /^(?:# to armour|#% increased armour(?: and [a-z ]+)?|# to armour \/ # to [a-z ]+)$/,
  ev: /^(?:# to evasion rating|#% increased (?:armour and )?evasion(?: rating)?(?: and energy shield)?|# to evasion rating \/ # to maximum energy shield|# to armour \/ # to evasion rating)$/,
  es: /^(?:# to maximum energy shield|#% increased (?:\w+ and )?energy shield|# to [a-z ]+ \/ # to maximum energy shield)$/
}
const tops = new Map<string, Totals>()
/** The best damage and defences of a kind, with the best tier of each plain line of them. */
export function topsOf(kind: string): Totals {
  const known = tops.get(kind)
  if (known) {
    return known
  }
  const found: Record<string, number> = {}
  for (const base of kindOf({ kind }).bases) {
    for (const [name, lines] of Object.entries(TOTAL_LINES)) {
      const best = [...familiesFor({ kind, base })]
        .filter(([key]) => lines.test(key.slice(7)))
        .map(([, [mod]]): Affix => ({ mod, tier: 1, at: 1, made: 'explicit' }))
      const value = shownOf(bare(kind, base, best), 20).totals[name] ?? 0
      if (value > (found[name] ?? 0)) {
        found[name] = value
      }
    }
  }
  tops.set(kind, found)
  return found
}

export const TWO_SOCKETS = /^(?:body|quarterstaff|bow|crossbow|talisman|two-\w+)$/
export const NO_SOCKETS =
  /^(?:wand|staff|sceptre|quiver|ring|amulet|belt|jewel|flask|charm|tablet|waystone|relic)$/
export const usualSockets = (kind: string): number =>
  NO_SOCKETS.test(kind) ? 0 : TWO_SOCKETS.test(kind) ? 2 : 1

const ranks = new Map<Base, number>()
function rankOf(kind: string, base: Base): number {
  if (!ranks.has(base)) {
    const { bases } = kindOf({ kind })
    bases.forEach((one) =>
      ranks.set(
        one,
        bases.filter(({ requires }) => (requires.level ?? 0) <= (one.requires.level ?? 0)).length /
          bases.length
      )
    )
  }
  return ranks.get(base) ?? 1
}

export function priced(piece: Piece): Priced {
  const { kind, base, rarity, affixes, unique, header } = piece
  const lines = affixes.flatMap(({ mod, at, made }) =>
    mod.lines.map(({ text }): PricedLine => {
      const shape = shapeOf(text)
      const top = unique ? 0 : topOf(kind, shape)
      const varies = [...text.matchAll(RANGE)].length > 0
      return {
        shape,
        quality: unique
          ? varies
            ? 0.4 + 0.6 * at
            : 0.5
          : top > 0
            ? Math.min(1, valueOf(text, at) / top)
            : 1,
        made,
        isRare: mod.file === 'Bloodmarked'
      }
    })
  )
  return {
    kind,
    rarity,
    name: unique?.name ?? base.name,
    lines,
    numbers: { ...shownOf(piece, 20).totals, ...header },
    tops: topsOf(kind),
    isCorrupted: piece.isCorrupted,
    isUnidentified: piece.isUnidentified,
    socketsAbove: piece.sockets - usualSockets(kind),
    itemLevel: piece.itemLevel,
    baseRank: rankOf(kind, base)
  }
}
export const priceOf = (piece: Piece): number => fairPrice(priced(piece)).price
export const uniquesOf = (kind: string): readonly Unique[] => {
  const names = new Set(kindOf({ kind }).bases.map(({ name }) => name))
  return UNIQUES.filter(({ base }) => names.has(base))
}
export const levelOf = ({ base, affixes, unique }: Piece): number =>
  Math.max(
    base.requires.level ?? 0,
    unique?.level ?? 0,
    ...affixes.map(({ mod }) => Math.floor(mod.level * 0.8))
  )
export { drawnFrom }
