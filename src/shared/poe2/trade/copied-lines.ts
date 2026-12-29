import type { CopiedHead, CopiedKind } from '../copied-item/item-text'
import { headOfItem, isNotWorn, isUnidentified, itemAlone } from '../copied-item/item-text'
import { officialBase } from '../build/game-names'
import {
  headerNumbers,
  headerOf,
  unreadHeader,
  WAYSTONE_HEADER,
  type HeaderNumbers
} from './waystone-header'

const RULE = /^-{8}$/
/** The kinds of tablet: around them, a magic one's name has its affixes. */
const TABLET =
  /(?<![\p{L}'’-])(?:(?:Abyss|Breach|Delirium|Expedition|Irradiated|Overseer|Ritual|Temple) (?:Precursor )?|Precursor )Tablet(?!\p{L})/u
const WHOLE_TABLET = /^\p{L}[\p{L}'’ -]{0,40} Tablet$/u
const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique'] as const
/** What nobody wears and is not searched by its name alone: its lines make its price too. */
const RELICS: readonly string[] = [
  'Relics',
  'Small Relics',
  'Medium Relics',
  'Large Relics',
  'Sanctified Relics'
]
export const isRelic = ({ itemClass }: Pick<ItemLines, 'itemClass'>): boolean =>
  RELICS.includes(itemClass)
export const SEARCHED_UNWORN: readonly string[] = ['Waystones', 'Tablet', ...RELICS]
const ENDING = /(?: \((?:implicit|rune|enchant|crafted|fractured|desecrated|mutated)\))+$/
/** Titles, reminders and what is said around the mods. */
const NOT_MODS = /^[{(]|^(?:Note|Grants Skill|Requires|Sockets):/
const LIKE_A_NAME = /^\p{L}[\p{L}\d'’() -]*$/u
const CORRUPTED = /^(?:Twice )?Corrupted$/
export const areCorrupted = (lines: readonly string[]): boolean =>
  lines.some((line) => CORRUPTED.test(line))
/** What the game writes of the item as a whole, on lines of their own. */
const MARKS =
  /^(?:(?:Twice )?Corrupted|Mirrored|Sanctified|Fractured Item|Unmodifiable|Foil Unique|Desecrated (?:Prefix|Suffix))$/
const USES = /^(\d+) uses? remaining$/i
const UNSCALABLE = ' — Unscalable Value'
const GRANTS = /^Grants Skill:/
const TIER = /\(Tier: (\d{1,2})\)/

export type ItemLines = {
  readonly itemClass: string
  readonly kind: CopiedKind | null
  readonly rarity: (typeof RARITIES)[number]
  /** Only of a unique: of the others it says nothing of the price. */
  readonly name: string | null
  /** Null for a tablet or a relic whose text does not say it for sure: of a tablet, what it does to a map
   *  tells which it is. */
  readonly base: string | null
  readonly unidentified: boolean
  readonly corrupted: boolean
  readonly mirrored: boolean
  readonly sanctified: boolean
  /** In percent; zero when it says none. */
  readonly quality: number
  /** For runes. */
  readonly sockets: number
  /** Of a tablet: how many maps it still changes. */
  readonly uses: number | null
  /** Of a waystone: what it shows above its lines. */
  readonly header: HeaderNumbers
  /** Some of that has a label the app does not know. */
  readonly isHeaderUnread: boolean
  readonly itemLevel: number | null
  /** What it takes to wear it. */
  readonly level: number
  /** Null for what does not hit by itself. */
  readonly damagePerSecond: number | null
  /** The physical part of it. */
  readonly physicalPerSecond: number
  readonly attacksPerSecond: number
  /** As the item shows them, already with its own mods; zero for what it does not have. */
  readonly defences: { readonly ar: number; readonly ev: number; readonly es: number }
  /** Its own mods, and those of its base apart. */
  readonly mods: readonly string[]
  readonly implicits: readonly string[]
  /** What its runes give. Whoever buys puts their own, so they are no part of the item. */
  readonly runes: readonly string[]
  /** What the corruption or an enchantment added. */
  readonly enchants: readonly string[]
  /** The skills it gives, each as its whole line. */
  readonly grants: readonly string[]
  /** One of its mods can no longer change; which, when the copy says it. */
  readonly fractured: boolean
  readonly fracturedLines: ReadonlySet<string>
  /** Of each line, when the copy has the details: 1 is the best. */
  readonly tiers: ReadonlyMap<string, number>
}

const ANY_DAMAGE = /^(?:Physical|Elemental|Fire|Cold|Lightning|Chaos) Damage: /
const PHYSICAL_DAMAGE = /^Physical Damage: /

const after = (lines: readonly string[], label: string): string | null =>
  lines
    .find((line) => line.startsWith(`${label}:`))
    ?.slice(label.length + 1)
    .trim() ?? null

function damageOf(lines: readonly string[], kinds: RegExp): number | null {
  const perSecond = Number.parseFloat(after(lines, 'Attacks per Second') ?? '')
  if (!(perSecond > 0)) {
    return null
  }
  const hits = lines
    .filter((line) => kinds.test(line))
    .flatMap((line) => [...line.matchAll(/(\d+)-(\d+)/g)])
  const damage = hits.reduce((sum, [, least, most]) => sum + (Number(least) + Number(most)) / 2, 0)
  return damage > 0 ? damage * perSecond : null
}

const shown = (lines: readonly string[], label: string): number =>
  Number.parseInt(after(lines, label) ?? '', 10) || 0

/** Copied with the details, some of them may be written only as a mod. */
const headerIn = (above: readonly string[], mods: readonly string[]): HeaderNumbers => ({
  ...headerNumbers(
    mods.flatMap((line) => {
      const { name, value, isLess } = headerOf(line) ?? {}
      return name && value && !isLess ? [`${WAYSTONE_HEADER[name].label}: ${value}`] : []
    })
  ),
  ...headerNumbers(above)
})

/** Of what changes a map or a trial; null for what is not sure. The game in Portuguese has other names for these,
 *  and the site knows only the English ones. */
function mapBase(
  { name, base, rarity }: CopiedHead,
  itemClass: string,
  isUnidentified: boolean
): string | null {
  if (itemClass === 'Tablet') {
    const written = base ?? name ?? ''
    // Alone in its line, one of a kind not known here is as sure as the others.
    const isAlone = rarity !== 'magic' || isUnidentified
    return isAlone && WHOLE_TABLET.test(written) ? written : (TABLET.exec(written)?.[0] ?? null)
  }
  if (RELICS.includes(itemClass)) {
    return /(?<![\p{L}'’-])\p{Lu}\p{L}+ Relic(?!\p{L})/u.exec(base ?? name ?? '')?.[0] ?? null
  }
  const tier = /\((?:Tier|Nível) (\d{1,2})\)/.exec(base ?? name ?? '')?.[1]
  return tier ? `Waystone (Tier ${tier})` : null
}

/** The base alone. A magic item's name has its affixes around it, and one whose base is not known would
 *  be searched by a name that nothing else has. */
function baseIn({ name, base }: CopiedHead, rarity: ItemLines['rarity']): string | null {
  if (rarity === 'Magic') {
    return officialBase(name ?? '')
  }
  // Without its second line, the only name left of a rare is the one drawn by lot, and of a unique its own.
  const written =
    (rarity === 'Normal' ? name : base)?.replace(/^(?:Superior|Exceptional) /, '') ?? ''
  return LIKE_A_NAME.test(written) ? written : null
}

/** What a copied item says, as the game writes it in English. Null for what is not searched one by one:
 *  what comes in piles, and any other language. */
export function linesOfItem(text: string): ItemLines | null {
  const lines = itemAlone(text)
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
  const itemClass = after(lines.slice(0, 1), 'Item Class') ?? ''
  const rarity = RARITIES.find((one) => one === after(lines.slice(0, 2), 'Rarity'))
  const head = headOfItem(text)
  const isOfMaps = SEARCHED_UNWORN.includes(itemClass)
  if (!rarity || (isNotWorn(text) && !isOfMaps)) {
    return null
  }
  const known = isOfMaps
    ? mapBase(head, itemClass, isUnidentified(text))
    : isUnidentified(text)
      ? (head.base ?? head.name)
      : baseIn(head, rarity)
  // Of a class the app does not know, only a base of the game's own list says what to look for.
  const isSure = isOfMaps || head.kind !== null || officialBase(known ?? '') !== null
  if (!isSure || (!known && (!isOfMaps || itemClass === 'Waystones'))) {
    return null
  }
  const levelAt = lines.findIndex((line) => line.startsWith('Item Level:'))
  const mods: string[] = []
  const implicits: string[] = []
  const runes: string[] = []
  const enchants: string[] = []
  const grants: string[] = []
  const tiers = new Map<string, number>()
  const fracturedLines = new Set<string>()
  let isUnderFractured = false
  let tier: number | null = null
  let uses: number | null = null
  const own = lines.slice(levelAt === -1 ? lines.findIndex((line) => RULE.test(line)) : levelAt + 1)
  /** Copied with the details, the line above a mod says where it is from. */
  let isUnderImplicit = false
  let isUnderCorruption = false
  for (const line of own) {
    if (line.startsWith('{') || RULE.test(line)) {
      isUnderImplicit = line.includes('Implicit Modifier')
      // With the details, what the corruption added may say so only here.
      isUnderCorruption = line.startsWith('{ Corruption ')
      tier = Number(TIER.exec(line)?.[1] ?? 0) || null
      isUnderFractured = line.startsWith('{ Fractured ')
    }
    // Under the header of a mod, the skill is what the mod gives.
    const isMod = tier !== null && GRANTS.test(line)
    if (GRANTS.test(line) && !isMod) {
      // What a rune gives goes with the rune.
      grants.push(...(line.includes('(rune)') ? [] : [line.replace(ENDING, '')]))
    }
    if (!line || RULE.test(line) || (NOT_MODS.test(line) && !isMod) || MARKS.test(line)) {
      continue
    }
    const bare = line.replace(UNSCALABLE, '')
    const ending = ENDING.exec(bare)
    const said = ending ? bare.slice(0, ending.index) : bare
    const isFrom = (from: string): boolean => ending?.[0].includes(`(${from})`) === true
    const left = USES.exec(said)?.[1]
    if (left) {
      uses = Number(left)
    } else if (isUnderImplicit || isFrom('implicit')) {
      implicits.push(said)
    } else if (isFrom('rune')) {
      runes.push(said)
    } else if (isUnderCorruption || isFrom('enchant')) {
      enchants.push(said)
    } else {
      mods.push(said)
      if (isUnderFractured || isFrom('fractured')) {
        fracturedLines.add(said)
      }
      if (tier !== null) {
        tiers.set(said, tier)
      }
    }
  }
  const asked =
    /Level (\d+)/.exec(after(lines, 'Requires') ?? '')?.[1] ?? after(lines, 'Level') ?? '0'
  return {
    itemClass,
    kind: head.kind,
    rarity,
    name: rarity === 'Unique' ? head.name : null,
    base: known,
    unidentified: isUnidentified(text),
    corrupted: areCorrupted(lines),
    mirrored: lines.includes('Mirrored'),
    sanctified: lines.includes('Sanctified'),
    quality: shown(lines, 'Quality'),
    sockets: (after(lines, 'Sockets') ?? '').split(/\s+/).filter(Boolean).length,
    uses,
    header: itemClass === 'Waystones' ? headerIn(lines.slice(0, levelAt), mods) : {},
    isHeaderUnread: unreadHeader(itemAlone(text).trim()).length > 0,
    itemLevel: Number.parseInt(after(lines, 'Item Level') ?? '', 10) || null,
    level: Number.parseInt(asked, 10) || 0,
    damagePerSecond: damageOf(lines, ANY_DAMAGE),
    physicalPerSecond: damageOf(lines, PHYSICAL_DAMAGE) ?? 0,
    attacksPerSecond: Number.parseFloat(after(lines, 'Attacks per Second') ?? '') || 0,
    defences: {
      ar: shown(lines, 'Armour'),
      ev: shown(lines, 'Evasion Rating'),
      es: shown(lines, 'Energy Shield')
    },
    mods,
    implicits,
    runes,
    enchants,
    grants,
    fractured: lines.includes('Fractured Item') || fracturedLines.size > 0,
    fracturedLines,
    tiers
  }
}
