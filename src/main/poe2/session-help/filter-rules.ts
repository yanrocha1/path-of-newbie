// What the app may write in a filter. One word the game does not know stops the whole file from
// loading, so a line is only written when all of it is here. The commands and their values are from
// https://www.pathofexile.com/item-filter/about, and only those that filters in use have too.

import { KEEPABLE } from '../../../shared/poe2/session-help/filter-steps'

const LINE = '\r\n'

/** The classes that filters the game opens already name. Claws, flails and axes are in the game's data
 *  but in none of those filters, so they stay out until the game is seen to take them. */
export const SURE_CLASSES = KEEPABLE
export type SureClass = (typeof SURE_CLASSES)[number]

const RARITIES = ['Normal', 'Magic', 'Rare', 'Unique']
const COLOURS = 'Red Green Blue Brown White Yellow Cyan Grey Orange Pink Purple'.split(' ')
const SHAPES =
  'Circle Diamond Hexagon Square Star Triangle Cross Moon Raindrop Kite Pentagon UpsideDownHouse'.split(
    ' '
  )

/** The only currency the app may hide, and only at the last step: a rare one is never here. */
export const SMALL_CURRENCY = ['Orb of Transmutation', 'Scroll of Wisdom', 'Transmutation Shard']

/** Whether the game has a base with this name. */
export type KnowsBase = (name: string) => boolean
type Rule = (values: readonly string[], knowsBase: KnowsBase) => boolean

const isNumber = (value: string | undefined, from: number, to: number): boolean =>
  /^\d{1,3}$/.test(value ?? '') && Number(value) >= from && Number(value) <= to

const eachOnce = (values: readonly string[], isKnown: (value: string) => boolean): boolean =>
  values.length > 0 && new Set(values).size === values.length && values.every(isKnown)

/** Exact names, always between quotes. */
const names =
  (isKnown: (name: string, knowsBase: KnowsBase) => boolean): Rule =>
  ([operator, ...values], knowsBase) =>
    operator === '==' &&
    eachOnce(values, (value) => /^"[^"]+"$/.test(value) && isKnown(value.slice(1, -1), knowsBase))

const colour: Rule = (values) =>
  values.length === 4 && values.every((value) => isNumber(value, 0, 255))

const atLeast =
  (from: number, to: number): Rule =>
  (values) =>
    values.length === 2 && values[0] === '>=' && isNumber(values[1], from, to)

const atMost =
  (from: number, to: number): Rule =>
  (values) =>
    values.length === 2 && values[0] === '<=' && isNumber(values[1], from, to)
const either =
  (one: Rule, other: Rule): Rule =>
  (values, knowsBase) =>
    one(values, knowsBase) || other(values, knowsBase)
/** Filters in use only have these with this word. */
const isTrue: Rule = (values) => values.length === 1 && values[0] === 'True'

const CONDITIONS: Readonly<Record<string, Rule>> = {
  AlwaysShow: isTrue,
  AreaLevel: atLeast(1, 100),
  BaseType: names((name, knowsBase) => knowsBase(name) || SMALL_CURRENCY.includes(name)),
  Class: names((name) => SURE_CLASSES.some((one) => one === name)),
  ItemLevel: either(atLeast(1, 100), atMost(1, 100)),
  Quality: either(atLeast(1, 100), atMost(0, 100)),
  Rarity: (values) => eachOnce(values, (value) => RARITIES.includes(value)),
  Sockets: either(atLeast(1, 6), atMost(0, 6)),
  TwiceCorrupted: isTrue,
  UnidentifiedItemTier: atMost(1, 4)
}

const LOOKS: Readonly<Record<string, Rule>> = {
  MinimapIcon: ([size, inColour, shape, ...more]) =>
    more.length === 0 &&
    isNumber(size, 0, 2) &&
    COLOURS.includes(inColour ?? '') &&
    SHAPES.includes(shape ?? ''),
  PlayAlertSound: ([sound, volume, ...more]) =>
    more.length === 0 && isNumber(sound, 1, 16) && isNumber(volume, 0, 300),
  PlayEffect: ([inColour, temp, ...more]) =>
    more.length === 0 && COLOURS.includes(inColour ?? '') && (temp ?? 'Temp') === 'Temp',
  SetBackgroundColor: colour,
  SetBorderColor: colour,
  SetFontSize: (values) => values.length === 1 && isNumber(values[0], 1, 45),
  SetTextColor: colour
}

function isSure(
  rules: Readonly<Record<string, Rule>>,
  line: string,
  knowsBase: KnowsBase
): boolean {
  const [command = '', ...values] = line.match(/"[^"]*"|[^\s"]+|"/g) ?? []
  return Object.hasOwn(rules, command) && rules[command]!(values, knowsBase)
}

/** One block, or null when the game might not take it. A look in doubt only loses its line; without one
 *  of its conditions a block would fit what it is not about, so then all of it goes. */
export function sureBlock(
  conditions: readonly string[],
  look: readonly string[],
  knowsBase: KnowsBase
): string | null {
  if (conditions.length === 0 || !conditions.every((line) => isSure(CONDITIONS, line, knowsBase))) {
    return null
  }
  const sure = look.filter((line) => isSure(LOOKS, line, knowsBase))
  return ['Show', ...[...conditions, ...sure].map((line) => `    ${line}`)].join(LINE)
}

const wordsAfter = (command: string, conditions: readonly string[]): string[] =>
  conditions
    .filter((line) => line.startsWith(`${command} `))
    .flatMap((line) => line.match(/"[^"]+"|[A-Za-z]+/g)?.slice(1) ?? [])

/** Whether these say all that a block must say before it may hide: the exact names, so that what is new
 *  in the game stays in sight, the part of the game, and for gear the rarity, never of a unique. */
function saysWhatItHides(conditions: readonly string[]): boolean {
  const classes = wordsAfter('Class', conditions)
  const rarities = wordsAfter('Rarity', conditions)
  const isCurrency = classes.includes('"Stackable Currency"')
  return (
    classes.length > 0 &&
    !classes.includes('"Charms"') &&
    wordsAfter('BaseType', conditions).length > 0 &&
    conditions.some((line) => line.startsWith('AreaLevel ')) &&
    !rarities.includes('Unique') &&
    (isCurrency
      ? classes.length === 1 &&
        wordsAfter('BaseType', conditions).every((name) =>
          SMALL_CURRENCY.includes(name.slice(1, -1))
        )
      : rarities.length > 0)
  )
}

/** One block that hides, or null when the game might not take it or it says too little. */
export function sureHide(conditions: readonly string[], knowsBase: KnowsBase): string | null {
  return conditions.every((line) => isSure(CONDITIONS, line, knowsBase)) &&
    saysWhatItHides(conditions)
    ? ['Hide', ...conditions.map((line) => `    ${line}`)].join(LINE)
    : null
}

/** The lines of a filter that the app would not write; for the tests. */
export function doubtsIn(text: string, knowsBase: KnowsBase): string[] {
  const lines = text.split(LINE)
  return lines.filter((line, at) => {
    if (line === '' || line.startsWith('# ')) {
      return false
    }
    if (line === 'Show') {
      // With no condition it would fit everything, and nothing under it would count.
      return !isSure(CONDITIONS, (lines[at + 1] ?? '').trim(), knowsBase)
    }
    if (line === 'Hide') {
      const rest = lines.slice(at + 1)
      const end = rest.findIndex((one) => !one.startsWith('    '))
      const conditions = rest.slice(0, end === -1 ? undefined : end).map((one) => one.trim())
      return sureHide(conditions, knowsBase) === null
    }
    return !(
      /^ {4}\S/.test(line) &&
      (isSure(CONDITIONS, line, knowsBase) || isSure(LOOKS, line, knowsBase))
    )
  })
}
