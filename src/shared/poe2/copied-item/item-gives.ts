import type { SwapWorseId } from '../swap'

/** What a line of an item gives by itself, with nothing to compare it to. */
export const GIVEN = [
  'life',
  'shield',
  'armour',
  'evasion',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'spirit',
  'moveSpeed',
  'damage',
  'skillLevel',
  'attackSpeed',
  'castSpeed',
  'critical',
  'mana',
  'str',
  'dex',
  'int'
] as const satisfies readonly (
  | SwapWorseId
  | 'armour'
  | 'evasion'
  | 'skillLevel'
  | 'attackSpeed'
  | 'castSpeed'
  | 'critical'
  | 'str'
  | 'dex'
  | 'int'
)[]
export type GivenId = (typeof GIVEN)[number]

/** A number as one line of the item says it: "4 to 9", "25%". */
export type Written = {
  readonly from: number
  readonly to: number | null
  readonly percent: boolean
}

/** `amount` is null where numbers of different lines do not add up, as with damage: then `written` has
 *  the number of each line, for the screen only. */
export type Given = {
  readonly what: GivenId
  readonly amount: number | null
  readonly percent: boolean
  readonly written?: readonly Written[]
}

export const ENDING = /(?: \((?:implicit|rune|enchant|crafted|fractured|desecrated|mutated)\))+$/
/** The least and the most a number could be, as the game writes it with the details. */
export const ROLLED = /(\d)\([^)]*\)/g

const RESISTANCE = /^\+(\d+(?:\.\d+)?)% to (.+) Resistances?$/
const ELEMENTS = [
  ['Fire', 'fire'],
  ['Cold', 'cold'],
  ['Lightning', 'lightning'],
  ['Chaos', 'chaos']
] as const
const ATTRIBUTE = /^\+(\d+) to (.*\b(?:Strength|Dexterity|Intelligence|Attributes)\b.*)$/
const ATTRIBUTES = [
  ['Strength', 'str'],
  ['Dexterity', 'dex'],
  ['Intelligence', 'int']
] as const

type Rule = readonly [line: RegExp, what: GivenId, percent: boolean]
const COUNTED: readonly Rule[] = [
  [/^\+(\d+) to maximum Life$/, 'life', false],
  [/^\+(\d+) to maximum Energy Shield$/, 'shield', false],
  [/^\+(\d+) to maximum Mana$/, 'mana', false],
  [/^\+(\d+) to Armour$/, 'armour', false],
  [/^\+(\d+) to Evasion Rating$/, 'evasion', false],
  [/^\+(\d+) to Spirit$/, 'spirit', false],
  [/^(\d+(?:\.\d+)?)% increased Movement Speed$/, 'moveSpeed', true],
  [/^(\d+(?:\.\d+)?)% increased Attack Speed$/, 'attackSpeed', true],
  [/^(\d+(?:\.\d+)?)% increased Cast Speed$/, 'castSpeed', true]
]
const NAMED: readonly (readonly [line: RegExp, what: GivenId])[] = [
  [/^(?!.*reduced)(?:Adds|\+?\d|Gain).*\bDamage\b(?!.*(?:taken|Recouped|Leech|Thorns))/i, 'damage'],
  [/^\+\d+ to Level of all .*Skills$/, 'skillLevel'],
  [/^(?!.*reduced)[+\d].*\bCritical\b/, 'critical'],
  [/^\d.*increased.*\bEnergy Shield\b/, 'shield'],
  [/^\d.*increased.*\bArmour\b/, 'armour'],
  [/^\d.*increased.*\bEvasion\b/, 'evasion']
]

function writtenIn(line: string, what: GivenId): readonly Written[] {
  const [, from, to, percent] = /(\d+(?:\.\d+)?)(?: to (\d+(?:\.\d+)?))?(%)?/.exec(line) ?? []
  // The damage of a critical hit has its number in the critical's own row.
  return from && !(what === 'damage' && line.includes('Critical'))
    ? [{ from: Number(from), to: to ? Number(to) : null, percent: percent !== undefined }]
    : []
}

function readLine(line: string): readonly Given[] {
  const [, resisted, which] = RESISTANCE.exec(line) ?? []
  if (resisted && which) {
    const all = which === 'all Elemental'
    return ELEMENTS.flatMap(([word, what]) =>
      which.startsWith('maximum') || !(all ? what !== 'chaos' : which.includes(word))
        ? []
        : [{ what, amount: Number(resisted), percent: true }]
    )
  }
  const [, points, names] = ATTRIBUTE.exec(line) ?? []
  if (points && names) {
    return ATTRIBUTES.flatMap(([word, what]) =>
      names === 'all Attributes' || names.split(/ and |, /).includes(word)
        ? [{ what, amount: Number(points), percent: false }]
        : []
    )
  }
  for (const [rule, what, percent] of COUNTED) {
    const amount = rule.exec(line)?.[1]
    if (amount) {
      return [{ what, amount: Number(amount), percent }]
    }
  }
  return NAMED.flatMap(([rule, what]) =>
    rule.test(line) ? [{ what, amount: null, percent: false, written: writtenIn(line, what) }] : []
  )
}

/** Whether there is a number to show: a name alone says nothing. */
export const hasNumber = ({ amount, written }: Pick<Given, 'amount' | 'written'>): boolean =>
  amount !== null || (written?.length ?? 0) > 0

/** Whether its short name tells all that the line says: "Damage" says nothing of whose, or when. */
export const isWhole = (line: string, { what }: Given): boolean =>
  RESISTANCE.test(line) || COUNTED.some(([rule, of]) => of === what && rule.test(line))

/** What these lines give, in the game's English, the ones people feel most first. */
export function givenBy(lines: readonly string[]): readonly Given[] {
  const all = lines.flatMap((line) =>
    readLine(line.trim().replace(ENDING, '').replace(ROLLED, '$1'))
  )
  return GIVEN.flatMap((what): readonly Given[] => {
    const same = all.filter((one) => one.what === what)
    const counted = same.filter(({ amount }) => amount !== null)
    const [first] = counted
    return first
      ? [{ ...first, amount: counted.reduce((sum, { amount }) => sum + amount!, 0) }]
      : same.slice(0, 1).map((one) => ({
          ...one,
          written: same.flatMap(({ written = [] }) => written)
        }))
  })
}
