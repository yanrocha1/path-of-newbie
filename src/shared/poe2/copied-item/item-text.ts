/** What an item copied in the game looks like. Any other text is left alone at once. */
export type CopiedKind =
  | 'ring'
  | 'amulet'
  | 'belt'
  | 'body'
  | 'helmet'
  | 'gloves'
  | 'boots'
  | 'shield'
  | 'buckler'
  | 'focus'
  | 'quiver'
  | 'wand'
  | 'staff'
  | 'quarterstaff'
  | 'sceptre'
  | 'mace'
  | 'twoHandMace'
  | 'axe'
  | 'twoHandAxe'
  | 'sword'
  | 'twoHandSword'
  | 'bow'
  | 'crossbow'
  | 'spear'
  | 'flail'
  | 'claw'
  | 'dagger'
  | 'talisman'
  | 'trap'
  | 'fishingRod'
  | 'jewel'
  | 'lifeFlask'
  | 'manaFlask'
  | 'charm'

export type CopiedRarity = 'normal' | 'magic' | 'rare' | 'unique'

export type CopiedHead = {
  /** In English, when it is known; null when it is damaged. */
  readonly name: string | null
  /** The line under the name of a rare or unique. */
  readonly base: string | null
  readonly kind: CopiedKind | null
  readonly rarity: CopiedRarity
  /** The game wrote that the person cannot use it: short of level or of an attribute. */
  readonly unusable: boolean
  /** The same two as the game wrote them, only when the person's game is not in English. */
  readonly said?: { readonly name: string | null; readonly base: string | null }
}

/** No item of the game is this long; what is longer is not even looked at. */
export const LONGEST_COPY = 20_000

/** The game writes these first, in the language it is played in. */
const LABELS: readonly (readonly [itemClass: string, rarity: string])[] = [
  ['Item Class', 'Rarity'],
  ['Classe do Item', 'Raridade'],
  ['Clase de objeto', 'Rareza'],
  ["Classe d'objet", 'Rareté'],
  ['Gegenstandsklasse', 'Seltenheit'],
  ['Класс предмета', 'Редкость'],
  ['아이템 종류', '아이템 희귀도'],
  ['物品種類', '稀有度'],
  ['アイテムクラス', 'レアリティ'],
  ['ชนิดไอเทม', 'ความหายาก']
]

const KINDS: Readonly<Record<string, CopiedKind>> = {
  Rings: 'ring',
  Amulets: 'amulet',
  Belts: 'belt',
  'Body Armours': 'body',
  Helmets: 'helmet',
  Gloves: 'gloves',
  Boots: 'boots',
  Shields: 'shield',
  'Tower Shields': 'shield',
  Targes: 'shield',
  'Crest Shields': 'shield',
  Bucklers: 'buckler',
  Foci: 'focus',
  Quivers: 'quiver',
  Wands: 'wand',
  Staves: 'staff',
  Quarterstaves: 'quarterstaff',
  Sceptres: 'sceptre',
  'One Hand Maces': 'mace',
  'Two Hand Maces': 'twoHandMace',
  'One Hand Axes': 'axe',
  'Two Hand Axes': 'twoHandAxe',
  'One Hand Swords': 'sword',
  'Two Hand Swords': 'twoHandSword',
  Bows: 'bow',
  Crossbows: 'crossbow',
  Spears: 'spear',
  Flails: 'flail',
  Claws: 'claw',
  Daggers: 'dagger',
  Talismans: 'talisman',
  Traps: 'trap',
  'Fishing Rods': 'fishingRod',
  Jewels: 'jewel',
  'Life Flasks': 'lifeFlask',
  'Mana Flasks': 'manaFlask',
  Charms: 'charm'
}

/** The kind of what is worn, by the class the game in English writes. */
export const kindOfClass = (itemClass: string): CopiedKind | null =>
  Object.hasOwn(KINDS, itemClass) ? KINDS[itemClass]! : null

/** The classes of the game that nobody wears. One that is not here may be new, so the engine tries it. */
const NOT_WORN: ReadonlySet<string> = new Set([
  'Currency',
  'Stackable Currency',
  'Skill Gems',
  'Support Gems',
  'Uncut Skill Gems',
  'Uncut Support Gems',
  'Uncut Spirit Gems',
  'Augment',
  'Omen',
  'Tablet',
  'Waystones',
  'Map Fragments',
  'Misc Map Items',
  'Breachstones',
  'Expedition Logbook',
  'Expedition Logbooks',
  'Inscribed Ultimatum',
  'Trial Coins',
  'Pinnacle Keys',
  'Vault Keys',
  'Wombgifts',
  'Relics',
  'Sanctified Relics',
  'Small Relics',
  'Medium Relics',
  'Large Relics',
  'Quest Items',
  'Instance Local Items',
  'Hidden Items',
  'Hideout Doodads',
  'Microtransactions',
  'Divination Cards',
  'Leaguestones',
  'Pantheon Souls',
  'Pieces',
  'Shards',
  'Shard Hearts',
  'Incursion Items',
  'Incubators',
  'Delve Socketable Currency',
  'Delve Stackable Socketable Currency',
  'Atlas Upgrade Items',
  'Contracts',
  'Blueprints',
  'Heist Gear',
  'Heist Tools',
  'Heist Cloaks',
  'Heist Brooches',
  'Heist Targets',
  'Archnemesis Mods',
  'Sentinels',
  'Memories'
])

const RARITIES: Readonly<Record<string, CopiedRarity>> = {
  magic: 'magic',
  rare: 'rare',
  unique: 'unique',
  relic: 'unique'
}
const RULE = /^-{8}$/
const LONGEST_NAME = 80

const linesOf = (text: string): string[] =>
  text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())

/** What comes after "Label:", or null when the line does not start with it. */
function after(line: string | undefined, label: string): string | null {
  const [said, rest] = /^([^:：]{1,40})[:：](.*)$/s.exec(line ?? '')?.slice(1) ?? []
  return said?.trim().toLowerCase() === label.toLowerCase() ? (rest ?? '').trim() : null
}

/** Of a class of the game that nobody wears, such as waystones, tablets and currency. False for a class
 *  not known here, and when the text does not say its class or says it in another language. */
export function isNotWorn(text: string): boolean {
  return NOT_WORN.has(after(linesOf(text)[0], 'Item Class') ?? '')
}

/** Its first two lines and its first rule are the game's own, in any of its languages. */
export function isItemText(text: string): boolean {
  if (text.length > LONGEST_COPY) {
    return false
  }
  const lines = linesOf(text)
  return (
    lines.some((line) => RULE.test(line)) &&
    LABELS.some(
      ([itemClass, rarity]) =>
        after(lines[0], rarity) !== null ||
        (after(lines[0], itemClass) !== null && after(lines[1], rarity) !== null)
    )
  )
}

/** What was written before an item pasted as the game wrote it. */
export function beforeItemText(text: string): string {
  const lines = text.split('\n')
  const at = lines.findIndex(
    (line, from) =>
      LABELS.some((labels) => labels.some((label) => after(line, label) !== null)) &&
      isItemText(lines.slice(from).join('\n'))
  )
  return at === -1 ? text : lines.slice(0, at).join('\n')
}

/** "You cannot use this item. Its stats will be ignored", and a rule, come before the name of what the
 *  person cannot use yet. No name of the game has a full stop. */
const SENTENCE = /[.。](?:\s|$)/
const HEADING = 2

/** The game keeps back what the item has: rare ones of the later maps also say of which tier. */
export function isUnidentified(text: string): boolean {
  return /^[^\S\n]*Unidentified(?: \(Tier \d+\))?[^\S\n]*$/m.test(text)
}

const JEWEL_CLASSES = ['Jewels', 'Joias'] as const

/** Where that sentence is; -1 when the game did not write it. */
function sentenceIn(lines: readonly string[]): number {
  return lines.findIndex(
    (line, at) => at > 0 && at <= HEADING && SENTENCE.test(line) && RULE.test(lines[at + 1] ?? '')
  )
}

/** "Place into an allocated Jewel Socket… Right click to remove…": how to use it, never what it does.
 *  In the bag and in the tree the game says other words there. */
const isHowTo = (lines: readonly string[]): boolean =>
  lines.length > 0 && lines.every((line) => /[.。]$/.test(line) && !/\d/.test(line))

function withoutHowTo(lines: readonly string[]): readonly string[] {
  const [itemClass] = lines
  if (!JEWEL_CLASSES.some((name) => itemClass?.endsWith(`: ${name}`))) {
    return lines
  }
  const rules = lines.flatMap((line, at) => (RULE.test(line) ? [at] : []))
  const left = rules.filter((from, at) => {
    const section = lines.slice(from + 1, rules[at + 1])
    return isHowTo(section.filter(Boolean))
  })
  return lines.filter(
    (_line, at) =>
      !left.some((from) => at >= from && at < (rules.find((to) => to > from) ?? Infinity))
  )
}

/** The item without what the game says of the person or of how to use a jewel: the name is again right
 *  under the rarity. */
export function itemAlone(text: string): string {
  const lines = linesOf(text)
  const at = sentenceIn(lines)
  const alone = withoutHowTo(at === -1 ? lines : lines.toSpliced(at, 2))
  return alone.length === lines.length ? text : alone.join('\r\n')
}

const words = (text: string): string => linesOf(itemAlone(text)).filter(Boolean).join('\n')

/** The very same item, whatever the game says of the person in one of the two texts. */
export const sameItem = (one: string, other: string): boolean => words(one) === words(other)

/** What can be drawn before anything is measured. */
export function headOfItem(text: string): CopiedHead {
  const lines = linesOf(itemAlone(text))
  const [itemClass, rarity] =
    LABELS.find(([, label]) => lines.slice(0, 2).some((line) => after(line, label) !== null)) ??
    LABELS[0]
  const at = lines.findIndex((line) => after(line, rarity) !== null)
  const said = RARITIES[after(lines[at], rarity)?.toLowerCase() ?? ''] ?? 'normal'
  const end = lines.findIndex((line) => RULE.test(line))
  const [name, base] = at === -1 || end < at ? [] : lines.slice(at + 1, end)
  const cut = (words: string | undefined): string | null => words?.slice(0, LONGEST_NAME) || null
  return {
    name: cut(name),
    base: cut(base),
    kind: KINDS[after(lines[0], itemClass) ?? ''] ?? null,
    rarity: said,
    unusable: sentenceIn(linesOf(text)) !== -1
  }
}
