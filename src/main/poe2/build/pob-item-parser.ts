import type { Poe2BuildItem, Poe2ItemHeader, Poe2ItemRarity } from '../../../shared/poe2/build'

const KNOWN_RARITIES: ReadonlySet<Poe2ItemRarity> = new Set([
  'NORMAL',
  'MAGIC',
  'RARE',
  'UNIQUE',
  'RELIC'
])

const POB_COLOR_CODES_RE = /\^(?:x[0-9A-Fa-f]{6}|\d)/g
const LEADING_POB_TAG_RE = /^\{([a-zA-Z0-9_:,.\s-]+)\}/

const METADATA_LINE_RE =
  /^(?:Item Class|Rarity|Unique ID|Item Level|LevelReq|Quality|Sockets|Rune Sockets|Rune|Runic Ward|Base Type Id|Talisman Tier|Unreleased|Radius|Limited to|Variant|Base Variant|Version|Selected Variant|Selected Base Variant|Selected Version|Selected Variant Group|Implicits|Crafted|Prefix|Suffix|Catalyst|CatalystQuality|Armour|ArmourBasePercentile|Evasion|EvasionBasePercentile|Energy Shield|EnergyShieldBasePercentile|Ward|WardBasePercentile|Physical Damage|Elemental Damage|Chaos Damage|Attacks per Second|Critical Hit Chance|Weapon Range|Block Chance|Spirit|Charm Slots|Charges|Uses|Duration|Life|Mana|Cluster Jewel|Requires|Requirements|Level|Str|Dex|Int|Foil Unique|League|Source|(?:Has|Selected) Alt Variant(?: Two| Three| Four| Five)?|Allow Duplicate Variants):/i

/** As the game writes it now ("Requires: Level 65, 77 Str"), as it did before ("Level: 65") and as
 *  Path of Building does. */
const LEVEL_REQ_RE = /^(?:LevelReq:\s*|Level:\s*|Requires:?\s(?:.*\s)?Level\s)(\d+)/i

const STANDALONE_METADATA_RE =
  /^(?:--------+|(?:Twice )?Corrupted|Mirrored|Split|Unidentified|Fractured Item|Synthesised Item|Synthesized Item|Shaper Item|Elder Item|Searing Exarch Item|Eater of Worlds Item|Sanctified|Desecrated)$/i

// Characters that show nothing or reorder the words around them, so a text could read one way and be another.
const HIDDEN_CHARS_RE =
  /[\u0080-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu

function stripControlChars(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code === 0x09 || code === 0x0a || (code >= 0x20 && code !== 0x7f)) {
      out += value[i]
    }
  }
  return out.replace(HIDDEN_CHARS_RE, '')
}

/** Path of Building's names for a crafted item nobody named: the base says more. */
const PLACEHOLDER_NAMES: ReadonlySet<string> = new Set(['Item', 'New Item'])

/** A name from the file used as a key: short, one line, and never one an object already has. */
export function sanitizeKey(input: string | undefined): string {
  const key = sanitizePlainText(input ?? '', 64)
    .replace(/\s+/g, ' ')
    .trim()
  return key in Object.prototype ? '' : key
}

export function sanitizePlainText(input: string, maxLength = 4096): string {
  const cleaned = stripControlChars(input.replace(/\r\n?/g, '\n')).replace(POB_COLOR_CODES_RE, '')
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned
}

function parseOptionalInt(value: string): number | null {
  const match = value.match(/-?\d+/)
  if (!match) {
    return null
  }
  const parsed = Number.parseInt(match[0], 10)
  return Number.isFinite(parsed) ? parsed : null
}

/** A unique carries the lines of its older versions and of its other choices, each with its number. */
const CHOICE_TAGS = ['variant', 'version', 'base', 'group'] as const
type ChoiceTag = (typeof CHOICE_TAGS)[number]

type Chosen = {
  readonly variants: ReadonlySet<number>
  readonly version: number | null
  readonly base: number | null
  /** The variant chosen in each group. */
  readonly groups: ReadonlyMap<number, number>
}

function chosenIn(lines: readonly string[]): Chosen {
  const variants = new Set<number>()
  const groups = new Map<number, number>()
  let version: number | null = null
  let base: number | null = null
  for (const line of lines) {
    const [, what, first, second] =
      /^Selected (Version|Base Variant|Variant Group|(?:Alt )?Variant(?: \w+)?):\s*(\d+)(?:\s*=\s*(\d+))?/i.exec(
        line
      ) ?? []
    const number = Number(first)
    if (what === 'Version') {
      version = number
    } else if (what === 'Base Variant') {
      base = number
    } else if (what === 'Variant Group') {
      groups.set(number, Number(second))
    } else if (what) {
      variants.add(number)
    }
  }
  return { variants, version, base, groups }
}

/** As Path of Building shows it; a choice the file does not say hides nothing. */
function isChosen(
  { choices }: ParsedLineTags,
  { variants, version, base, groups }: Chosen
): boolean {
  const { group, variant } = choices
  if (version !== null && choices.version && !choices.version.includes(version)) {
    return false
  }
  if (base !== null && choices.base && !choices.base.includes(base)) {
    return false
  }
  if (group && groups.size > 0) {
    return group.some((one) => variant?.includes(groups.get(one) ?? Number.NaN))
  }
  return !variant || variants.size === 0 || variant.some((one) => variants.has(one))
}

type ParsedLineTags = {
  readonly tags: ReadonlySet<string>
  /** Numbers of the choices the line is for, by the tag that has them; without a tag, all of them. */
  readonly choices: Readonly<Partial<Record<ChoiceTag, readonly number[]>>>
  readonly text: string
}

function parseModTags(rawLine: string): ParsedLineTags {
  let rest = rawLine.trim()
  const tags = new Set<string>()
  const choices: Partial<Record<ChoiceTag, readonly number[]>> = {}

  while (rest.startsWith('{')) {
    const match = rest.match(LEADING_POB_TAG_RE)
    if (!match) {
      break
    }
    const content = match[1]!.trim()
    rest = rest.slice(match[0].length).trimStart()
    const lower = content.toLowerCase()
    const choice = CHOICE_TAGS.find((tag) => lower.startsWith(`${tag}:`))
    if (choice) {
      choices[choice] = lower
        .slice(choice.length + 1)
        .split(',')
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((num) => Number.isInteger(num))
    } else if (!lower.startsWith('tags:') && !lower.startsWith('range:')) {
      tags.add(lower)
    }
  }

  return { tags, choices, text: rest.trim() }
}

const HEADER_NUMBERS: Readonly<Record<string, keyof Poe2ItemHeader>> = {
  Armour: 'armour',
  Evasion: 'evasion',
  'Evasion Rating': 'evasion',
  'Energy Shield': 'energyShield',
  'Runic Ward': 'ward',
  Ward: 'ward',
  Spirit: 'spirit'
}

function headerOf(lines: readonly string[]): Poe2ItemHeader {
  const header: Record<string, number | boolean> = {}
  for (const line of lines) {
    const [, label = '', value = ''] = /^([A-Za-z ]+):\s*(.*)$/.exec(line) ?? []
    const field = Object.hasOwn(HEADER_NUMBERS, label) ? HEADER_NUMBERS[label] : undefined
    const number = field ? parseOptionalInt(value.replaceAll(',', '')) : null
    if (field && number !== null) {
      header[field] = number
    } else if (label === 'Sockets') {
      header.sockets = value.split(/\s+/).filter(Boolean).length
    } else if (line === 'Mirrored') {
      header.mirrored = true
    }
  }
  return header
}

/** Some uniques list every skill or notable they could have, near a thousand of them. */
const LONGEST_TEXT = 131_072
/** What an item itself may say, once only the chosen lines are left. */
const LONGEST_SAID = 16_384

/** Parses the plain-text body inside a PoB2 `<Item id="...">` element. */
export function parsePobItemText(id: string, rawText: string): Poe2BuildItem {
  const cleaned = sanitizePlainText(rawText, LONGEST_TEXT)
  const rawLines = cleaned
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)

  let index = 0
  if (rawLines[index]?.startsWith('Item Class:')) {
    index += 1
  }

  let rarity: Poe2ItemRarity = 'UNKNOWN'
  const rarityMatch = rawLines[index]?.match(/^Rarity:\s*([A-Za-z]+)/i)
  if (rarityMatch) {
    const upper = rarityMatch[1]!.toUpperCase() as Poe2ItemRarity
    if (KNOWN_RARITIES.has(upper)) {
      rarity = upper
    }
    index += 1
  }

  if (rawLines[index] === '--------') {
    index += 1
  }

  const isFoilUnique = rawLines.some((line) => line.includes('Foil Unique'))
  if (rarity === 'UNIQUE' && isFoilUnique) {
    rarity = 'RELIC'
  }
  const isUnidentified = rawLines.some((line) => line === 'Unidentified')
  const isCorrupted = rawLines.some((line) => /^(?:Twice )?Corrupted$/.test(line))

  let name = ''
  let base = ''
  if (index < rawLines.length) {
    if (rarity === 'RARE' || rarity === 'UNIQUE' || rarity === 'RELIC') {
      const firstLine = rawLines[index]!
      const secondLine = rawLines[index + 1]
      if (
        !isUnidentified &&
        secondLine &&
        !METADATA_LINE_RE.test(secondLine) &&
        !STANDALONE_METADATA_RE.test(secondLine)
      ) {
        name = firstLine
        base = secondLine
        index += 2
      } else {
        name = firstLine
        base = firstLine
        index += 1
      }
    } else {
      name = rawLines[index]!
      base = rawLines[index]!
      index += 1
    }
  }

  let itemLevel: number | null = null
  let levelReq: number | null = null
  let quality: number | null = null
  let implicitsCount: number | null = null

  const chosen = chosenIn(rawLines.slice(index))

  // First pass on remaining lines to read header metadata.
  for (let i = index; i < rawLines.length; i += 1) {
    const line = rawLines[i]!
    const asked = LEVEL_REQ_RE.exec(line)
    if (asked) {
      levelReq = Number(asked[1])
    } else if (line.startsWith('Item Level:')) {
      itemLevel = parseOptionalInt(line.slice('Item Level:'.length))
    } else if (line.startsWith('Quality:')) {
      quality = parseOptionalInt(line.slice('Quality:'.length))
    } else if (line.startsWith('Implicits:')) {
      implicitsCount = parseOptionalInt(line.slice('Implicits:'.length))
    }
  }

  const enchantLines: string[] = []
  const runeLines: string[] = []
  const implicitLines: string[] = []
  const explicitLines: string[] = []

  let seenImplicitsHeader = implicitsCount === null
  let remainingImplicits = implicitsCount ?? 0
  let said = 0

  for (let i = index; i < rawLines.length; i += 1) {
    const line = rawLines[i]!
    if (line.startsWith('Implicits:')) {
      seenImplicitsHeader = true
      continue
    }
    if (
      METADATA_LINE_RE.test(line) ||
      STANDALONE_METADATA_RE.test(line) ||
      LEVEL_REQ_RE.test(line)
    ) {
      continue
    }

    const parsed = parseModTags(line)
    if (!parsed.text) {
      continue
    }
    // The header counts the lines of the choices not taken too.
    const isCounted = seenImplicitsHeader && remainingImplicits > 0
    remainingImplicits -= isCounted ? 1 : 0
    const isBase = parsed.text === base && Object.keys(parsed.choices).length > 0
    if (isBase || !isChosen(parsed, chosen)) {
      continue
    }
    said += parsed.text.length
    if (said > LONGEST_SAID) {
      break
    }

    if (parsed.tags.has('rune')) {
      runeLines.push(parsed.text)
    } else if (parsed.tags.has('enchant')) {
      enchantLines.push(parsed.text)
    } else if (parsed.tags.has('implicit') || isCounted) {
      implicitLines.push(parsed.text)
    } else {
      explicitLines.push(parsed.text)
    }
  }

  const lines = [...enchantLines, ...runeLines, ...implicitLines, ...explicitLines]

  return {
    id,
    name: (base && PLACEHOLDER_NAMES.has(name) ? base : name || base) || `Item ${id}`,
    base: base || name || `Item ${id}`,
    rarity,
    itemLevel,
    levelReq,
    quality,
    corrupted: isCorrupted,
    enchantLines,
    runeLines,
    implicitLines,
    explicitLines,
    lines,
    header: headerOf(rawLines.slice(index))
  }
}
