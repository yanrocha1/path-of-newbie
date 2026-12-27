// A small reader of item filters, for the tests: it goes down the blocks as the game does. Written apart
// from the code that writes them, so a mistake in one does not hide in the other.

export type GroundItem = {
  readonly itemClass: string
  readonly base: string
  readonly rarity: 'Normal' | 'Magic' | 'Rare' | 'Unique'
  readonly itemLevel: number
  readonly areaLevel: number
  readonly quality: number
  readonly sockets: number
  /** Of its mods, while nobody read them. */
  readonly modTier?: number
  readonly alwaysShow?: boolean
  readonly twiceCorrupted?: boolean
  readonly corrupted?: boolean
}
type Line = { readonly command: string; readonly operator: string; readonly values: string[] }
type Block = { readonly shows: boolean; readonly goesOn: boolean; readonly lines: Line[] }

const NUMBERS: Readonly<Record<string, (item: GroundItem) => number>> = {
  AreaLevel: ({ areaLevel }) => areaLevel,
  ItemLevel: ({ itemLevel }) => itemLevel,
  Quality: ({ quality }) => quality,
  Sockets: ({ sockets }) => sockets,
  StackSize: () => 1,
  UnidentifiedItemTier: ({ modTier }) => modTier ?? 0
}
const SAID: Readonly<Record<string, (item: GroundItem) => boolean>> = {
  AlwaysShow: ({ alwaysShow }) => alwaysShow === true,
  /** One the game does not have yet: whatever it asks, the item is it. */
  NewThing: () => true,
  Corrupted: ({ corrupted }) => corrupted === true,
  TwiceCorrupted: ({ twiceCorrupted }) => twiceCorrupted === true
}
const ORDER = ['Normal', 'Magic', 'Rare', 'Unique']
const LOOKS = /^(?:Set|Play|Minimap)/

function compares(one: number, operator: string, other: number): boolean {
  switch (operator) {
    case '>=':
      return one >= other
    case '<=':
      return one <= other
    case '>':
      return one > other
    case '<':
      return one < other
    case '':
    case '=':
    case '==':
      return one === other
    default:
      throw new Error(`no such operator: ${operator}`)
  }
}

function fits({ command, operator, values }: Line, item: GroundItem): boolean {
  const number = NUMBERS[command]
  if (number) {
    return compares(number(item), operator, Number(values[0]))
  }
  const said = SAID[command]
  if (said) {
    return said(item) === (values[0] === 'True')
  }
  if (command === 'Rarity') {
    return operator === '' || operator === '=='
      ? values.includes(item.rarity)
      : compares(ORDER.indexOf(item.rarity), operator, ORDER.indexOf(values[0]!))
  }
  const text = command === 'Class' ? item.itemClass : command === 'BaseType' ? item.base : null
  if (text === null) {
    throw new Error(`no such condition: ${command}`)
  }
  return values.some((value) => (operator === '==' ? text === value : text.includes(value)))
}

export function readFilter(text: string): (item: GroundItem) => boolean {
  const blocks: { shows: boolean; goesOn: boolean; lines: Line[] }[] = []
  for (const raw of text.split(/\r?\n/)) {
    const [word = '', ...rest] = (raw.split('#')[0] ?? '').match(/"[^"]*"|[^\s"]+/g) ?? []
    if (word === '' || LOOKS.test(word)) {
      continue
    }
    if (word === 'Show' || word === 'Hide') {
      blocks.push({ shows: word === 'Show', goesOn: false, lines: [] })
    } else if (word === 'Continue') {
      blocks.at(-1)!.goesOn = true
    } else {
      const operator = /^[<>=]+$/.test(rest[0] ?? '') ? rest.shift()! : ''
      const values = rest.map((value) => value.replaceAll('"', ''))
      blocks.at(-1)!.lines.push({ command: word, operator, values })
    }
  }
  return (item) => {
    let shows = true
    for (const block of blocks as readonly Block[]) {
      if (block.lines.every((line) => fits(line, item))) {
        shows = block.shows
        if (!block.goesOn) {
          break
        }
      }
    }
    return shows
  }
}

/** An invented family of filters, from the softest to the strictest: the same blocks in each, which one
 *  after the other begin to hide. Some hide what the app never may. */
const FAMILY: readonly { readonly from: number; readonly says: readonly string[] }[] = [
  { from: 9, says: ['Class "Waystones"', 'AreaLevel >= 80'] },
  { from: 2, says: ['Class "Currency"', 'BaseType "Transmutation Shard" "Regal Shard"'] },
  { from: 3, says: ['Class == "Charms"', 'Rarity Normal Magic'] },
  { from: 1, says: ['Class == "Life Flasks" "Mana Flasks"', 'Rarity Normal', 'ItemLevel <= 60'] },
  { from: 4, says: ['Class "Jewels" "Tablet"', 'Rarity Magic'] },
  {
    from: 3,
    says: ['Rarity <= Rare', 'Class == "Body Armours" "Boots" "Gloves"', 'AreaLevel >= 65']
  },
  { from: 2, says: ['Rarity <= Magic', 'BaseType "Crude Bow" "Shortbow"'] },
  { from: 4, says: ['Class == "Belts"', 'AreaLevel >= 65'] },
  { from: 4, says: ['Rarity <= Unique', 'Class == "Helmets"', 'AreaLevel >= 65'] },
  { from: 1, says: ['Rarity Normal', 'Class "Bows" "Wands" "Helmets"', 'AreaLevel >= 40'] },
  { from: 0, says: ['Rarity Normal', 'Class "Wands"', 'AreaLevel >= 60'] },
  { from: 3, says: ['Class "Augment"', 'AreaLevel >= 70'] },
  { from: 4, says: ['AreaLevel >= 75', 'Rarity Normal'] }
]
export const FAMILY_NAMES = [
  'Pretend loot 2 - 0-SOFT',
  'Pretend loot 2 - 1-REGULAR',
  'Pretend loot 2 - 2-SEMI-STRICT',
  'Pretend loot 2 - 3-STRICT',
  'Pretend loot 2 - 4-VERY-STRICT',
  'Pretend loot 2 - 5-UBER-STRICT'
]
export const familyFile = (place: number): string =>
  [
    '# Pretend filter',
    ...FAMILY.map(({ from, says }) =>
      [
        `${place >= from ? 'Hide' : 'Show'} # $tier->"x"`,
        ...says.map((line) => `\t${line}`),
        '\tSetFontSize 20',
        ''
      ].join('\r\n')
    )
  ].join('\r\n')
