import type { FilterBase, FilterStep } from '../../../shared/poe2/session-help'
import type { BaseList } from './base-list'
import { LEFT_ALONE, NOT_OF_THE_BEST, NOT_WORTH_MAKING } from './filter-cuts'
import { SURE_CLASSES } from './filter-rules'

// Filters that come in several files, from the softest to the strictest, told apart by a number and a
// word at the end of the name. The app goes up one at a time, and only reads them.

type Member = { readonly family: string; readonly place: number }

/** "Some filter 2 - 3-STRICT" and "Some filter 2 - 3-STRICT (sounds)" are of two families. */
function memberOf({ id, name }: FilterBase): Member | null {
  const found = /^(.*?)(\d)-([A-Z]+(?:-[A-Z]+)*)(\s*\(.*\))?$/i.exec(name)
  // The first number of the last word: "2" in "Filter-2 1-REGULAR" is of the name.
  return found && !/\d$/.test(found[1]!)
    ? {
        family: [
          id.includes('/') ? 'online' : 'own',
          found[1]!.trim().toLowerCase(),
          (found[4] ?? '').trim().toLowerCase()
        ].join('|'),
        place: Number(found[2])
      }
    : null
}

/** The strictest place that goes with each step. Who picked a stricter one keeps it. */
const STRICTEST: Readonly<Record<FilterStep, number>> = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 }

/** The one this many above the person's own, if it and all between are there; `raised` says how many it
 *  found within the limit of the step. */
export function raisedBase(
  bases: readonly FilterBase[],
  own: string,
  raise: number,
  step: FilterStep
): { readonly id: string; readonly raised: number } {
  const members = bases.flatMap((base) => {
    const member = memberOf(base)
    return member ? [{ ...member, id: base.id }] : []
  })
  const from = members.find(({ id }) => id === own)
  let now = { id: own, raised: 0 }
  while (from && now.raised < raise && from.place + now.raised < STRICTEST[step]) {
    const next = members.filter(
      ({ family, place }) => family === from.family && place === from.place + now.raised + 1
    )
    if (next.length !== 1) {
      break
    }
    now = { id: next[0]!.id, raised: now.raised + 1 }
  }
  return now
}

const HEADER = /^\s*(Show|Hide|Minimal)\b/
export const GEAR: ReadonlySet<string> = new Set(
  SURE_CLASSES.filter(
    (one) => !['Charms', 'Life Flasks', 'Mana Flasks', 'Stackable Currency'].includes(one)
  )
)
const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique']

export type FilterBlock = { readonly lines: readonly string[]; readonly says: readonly string[] }

/** What comes before the first block, and each block with its conditions as plain words. */
export function blocksOf(text: string): readonly FilterBlock[] {
  const blocks: { lines: string[]; says: string[] }[] = [{ lines: [], says: [] }]
  for (const line of text.split('\n')) {
    if (HEADER.test(line)) {
      blocks.push({ lines: [], says: [] })
    }
    const block = blocks.at(-1)!
    block.lines.push(line)
    // The end of a line of Windows would keep the note from being taken off.
    const says = line
      .trimEnd()
      .replace(/#(?=(?:[^"]*"[^"]*")*[^"]*$).*$/, '')
      .trim()
      .replace(/\s+/g, ' ')
    if (says && !/^(?:Show|Hide|Minimal|Set|Play|Custom|Minimap|Disable|Enable)/.test(says)) {
      block.says.push(says)
    }
  }
  return blocks
}

export const isHiding = ({ lines }: FilterBlock): boolean =>
  /^\s*(?:Hide|Minimal)\b/.test(lines[0] ?? '')
const keyOf = ({ says }: FilterBlock): string => says.toSorted().join('\n')

export function parts(says: string): { command: string; operator: string; values: string[] } {
  const [command = '', ...rest] = says.match(/"[^"]*"|[^\s"]+/g) ?? []
  const operator = /^[<>=!]+$/.test(rest[0] ?? '') ? rest.shift()! : ''
  return { command, operator, values: rest.map((value) => value.replaceAll('"', '')) }
}

export function raritiesIn({ operator, values }: ReturnType<typeof parts>): readonly string[] {
  if (['', '=', '=='].includes(operator)) {
    return values
  }
  const at = RARITIES.indexOf(values[0] ?? '')
  const isTo = operator === '<=' || operator === '<'
  return at !== -1 && isTo ? RARITIES.slice(0, operator === '<=' ? at + 1 : at) : RARITIES
}

const quoted = (all: readonly string[]): string => all.map((one) => `"${one}"`).join(' ')

const AS_THEY_ARE = new Set(['BaseType', 'Class', 'Rarity', 'Mirrored', 'Corrupted'])

/** The bases a filter shows for what they are, whatever their level: the odd ones that fetch a price
 *  even plain. By rarity, since of some only the plain ones do. */
export function namedIn(text: string): (name: string, rarity: string) => boolean {
  const found = new Set(
    blocksOf(text)
      .slice(1)
      .flatMap((block) => {
        const said = block.says.map(parts)
        const names = said.filter(
          ({ command, operator }) => command === 'BaseType' && ['', '=', '=='].includes(operator)
        )
        const rarity = said.find((one) => one.command === 'Rarity')
        return isHiding(block) ||
          names.length === 0 ||
          !said.every(({ command }) => AS_THEY_ARE.has(command))
          ? []
          : (rarity ? raritiesIn(rarity) : RARITIES).flatMap((one) =>
              names[0]!.values.map((name) => `${one}|${name}`)
            )
      })
  )
  return (name, rarity) => found.has(`${rarity}|${name}`)
}

/** The same block, made to hide only gear the app knows by name; null when it may hide anything else. */
function onlyKnownGear(block: FilterBlock, bases: BaseList): string[] | null {
  const said = block.says.map(parts)
  const of = (command: string) => said.filter((one) => one.command === command)
  const [classes, names, rarities] = [of('Class'), of('BaseType'), of('Rarity')]
  const classOf = (name: string): string => bases.get(name)?.itemClass ?? ''
  const isPlain = [...classes, ...names].every(({ operator }) => ['', '=', '=='].includes(operator))
  const isSure =
    isPlain &&
    rarities.length > 0 &&
    rarities.every(
      (one) =>
        one.values.length > 0 &&
        raritiesIn(one).every((rarity) => ['Normal', 'Magic', 'Rare'].includes(rarity))
    ) &&
    classes.every(({ values }) => values.every((value) => GEAR.has(value))) &&
    names.every(({ values }) => values.every((value) => GEAR.has(classOf(value)))) &&
    classes.length + names.length > 0
  if (!isSure) {
    return null
  }
  const [header = '', ...rest] = block.lines
  const end = header.endsWith('\r') ? '\r' : ''
  const sparing = (lines: readonly string[]): string[] => sparingTheBetter(lines, rarities, end)
  if (names.length > 0) {
    // Part of a name would also fit a base that is new in the game.
    const lines = block.lines.map((line) => line.replace(/^(\s*BaseType)\s+(?:==?\s*)?/, '$1 == '))
    const kinds = new Set(names.flatMap(({ values }) => values.map(classOf)))
    return sparing(
      classes.length > 0 ? lines : lines.toSpliced(1, 0, `\tClass == ${quoted([...kinds])}${end}`)
    )
  }
  const ofClasses = classes.flatMap(({ values }) => values)
  const known = [...bases.values()]
    .filter(({ itemClass }) => ofClasses.some((one) => itemClass.includes(one)))
    .map(({ name }) => name)
  return sparing([header, `\tBaseType == ${quoted(known)}${end}`, ...rest])
}

/** The same block without the better ones, and the plain ones in a block of their own: only of them the
 *  level of the item is worth something. */
function sparingTheBetter(
  lines: readonly string[],
  rarities: readonly ReturnType<typeof parts>[],
  end: string
): string[] {
  const [header = '', ...rest] = lines
  const all = RARITIES.filter((one) => rarities.every((said) => raritiesIn(said).includes(one)))
  const others = rest.filter((line) => !/^\s*Rarity\b/.test(line))
  const block = (some: readonly string[], ...more: readonly string[]): string[] =>
    some.length === 0
      ? []
      : [
          header,
          ...[`Rarity ${some.join(' ')}`, ...LEFT_ALONE, ...more].map((line) => `\t${line}${end}`),
          ...others
        ]
  return [
    ...block(
      all.filter((one) => one === 'Normal'),
      NOT_WORTH_MAKING
    ),
    ...block(
      all.filter((one) => one !== 'Normal'),
      NOT_OF_THE_BEST
    )
  ]
}

type Condition = ReturnType<typeof parts>
/** A block with all that is asked of it many times over: a filter in use has thousands. */
type Studied = FilterBlock & {
  readonly key: string
  readonly hides: boolean
  /** The game reads on after it, so what it says is not the last word. */
  readonly goesOn: boolean
  readonly said: readonly Condition[]
}
const studied = (block: FilterBlock): Studied => ({
  ...block,
  key: keyOf(block),
  hides: isHiding(block),
  goesOn: block.says.includes('Continue'),
  said: block.says.map(parts)
})

/** Whether nothing can have a value of both. Of parts of names there is no telling, so that is a no. */
function haveNothingInCommon(one: Condition, other: Condition): boolean {
  if (one.command !== other.command) {
    return false
  }
  if (one.command === 'Rarity') {
    return !raritiesIn(one).some((rarity) => raritiesIn(other).includes(rarity))
  }
  const [whole, rest] = one.operator === '==' ? [one, other] : [other, one]
  if (!['Class', 'BaseType'].includes(one.command) || whole.operator !== '==') {
    return false
  }
  return rest.operator === '=='
    ? !whole.values.some((value) => rest.values.includes(value))
    : ['', '='].includes(rest.operator) &&
        !whole.values.some((value) => rest.values.some((part) => value.includes(part)))
}
const areApart = (one: Studied, other: Studied): boolean =>
  one.said.some((mine) => other.said.some((theirs) => haveNothingInCommon(mine, theirs)))

/** Two of the same family say nearly the same; another author's of the same name does not. */
const ALIKE = 0.5

/** The stricter one as the app writes it under its own: what the person's own did not hide is hidden
 *  only when it is known gear, and otherwise shown in the small look the block has. Null when it takes
 *  parts from other files, which nobody here can judge, or is not of the same family after all. */
export function raisedText(own: string, stricter: string, bases: BaseList): string | null {
  if (/^\s*Import\b/m.test(stricter)) {
    return null
  }
  const mine = blocksOf(own).slice(1).map(studied)
  const theirs = blocksOf(stricter).map(studied)
  const theirKeys = new Set(theirs.slice(1).map(({ key }) => key))
  if (mine.filter(({ key }) => theirKeys.has(key)).length < mine.length * ALIKE) {
    return null
  }
  const hidden = new Map<string, number>()
  mine.forEach(({ hides, goesOn, key }, at) => {
    if (hides && !goesOn && !hidden.has(key)) {
      hidden.set(key, at)
    }
  })
  const showing = mine.flatMap((block, at) => (block.hides || block.goesOn ? [] : [{ block, at }]))
  const shown = new Set<string>()
  return theirs
    .flatMap((block) => {
      if (!block.hides) {
        shown.add(block.key)
        return block.lines
      }
      const until = hidden.get(block.key)
      if (until !== undefined) {
        // What the person's own showed before it came to hide this, and the stricter one no longer does.
        const lost = showing.flatMap((one) =>
          one.at < until && !shown.has(one.block.key) && !areApart(one.block, block)
            ? [one.block]
            : []
        )
        const gear = lost.length > 0 ? onlyKnownGear(block, bases) : null
        if (gear) {
          return gear
        }
        lost.forEach(({ key }) => shown.add(key))
        return [...lost.flatMap(({ lines }) => lines), ...block.lines]
      }
      const [header = '', ...rest] = block.lines
      return (
        onlyKnownGear(block, bases) ?? [
          header.replace(/^(\s*)(?:Hide|Minimal)\b/, '$1Show'),
          ...rest
        ]
      )
    })
    .join('\n')
}
