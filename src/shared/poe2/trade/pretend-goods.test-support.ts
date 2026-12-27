import {
  bell,
  between,
  PRETEND_KINDS,
  UNIQUES,
  type Kind,
  type PretendKind,
  type Random
} from './pretend-kinds.test-support'
import { adValues, type AdValues } from './ad-values'
import { readLine } from './trade-stats'

type Line = {
  readonly text: string
  readonly shape: string
  readonly value: number
  /** At the best of the range that the game writes beside it, or nearly. */
  readonly isTop: boolean
}
export type PretendGood = {
  readonly kind: PretendKind
  readonly name: string | null
  readonly base: string
  readonly rarity: 'Rare' | 'Unique'
  readonly corrupted: boolean
  readonly level: number
  readonly lines: readonly Line[]
  /** As the site compares them: with 20 of quality, and with the runes of who sells. */
  readonly equipment: Readonly<Record<string, number>>
  /** In exalted. What one like it sells for within a day or so. */
  readonly worth: number
  readonly text: string
  /** As the ad of one like it says what it gives. */
  readonly gives: AdValues
}

export type League = {
  readonly random: Random
  readonly wants: ReadonlyMap<string, number>
  readonly rates: Readonly<Record<string, number>>
  /** How far two that look the same are from each other in price. */
  readonly taste: number
}

type Ends = readonly [low: number, high: number]
/** A mod comes in tiers, and the game writes the range of its own tier: the best of a low one is no good
 *  mod. A jewel and a unique have only one. */
const TIERS = 5
function tierOf(value: number, [low, high]: Ends, many: number): Ends {
  const size = (high - low + 1) / many
  if (size < 2) {
    return [low, high]
  }
  const at = Math.min(many - 1, Math.max(0, Math.floor((value - low) / size)))
  const first = Math.round(low + at * size)
  return [Math.min(value, first), Math.max(value, Math.round(low + (at + 1) * size) - 1)]
}

const lineOf = (template: string, value: number, ends: Ends, many = TIERS): Line => {
  const [low, high] = tierOf(value, ends, many)
  const rolled = (part: number): string => {
    const [one, from, to] = [value, low, high].map((number) =>
      Math.max(part === 1 ? -Infinity : 1, Math.round(number * part))
    )
    return `${one}(${from}-${to})`
  }
  const text = template.startsWith('Adds')
    ? template.replace('#', rolled(0.6)).replace('#', rolled(1.4))
    : template.replaceAll('#', rolled(1))
  const { shape, numbers } = readLine(text)
  return {
    text,
    shape,
    value: numbers.reduce((sum, one) => sum + one, 0) / numbers.length,
    isTop: value >= low + (high - low) * 0.8
  }
}

/** People pay for the high end of a mod far more than for the middle of it. */
const pays = (roll: number): number => 0.25 * roll + 0.75 * roll ** 2

export function makeGood(kind: PretendKind, league: League): PretendGood {
  const { random, wants } = league
  const of: Kind = PRETEND_KINDS[kind]
  const { itemClass, bases, mods, shield, weapon } = of
  const isUnique = kind === 'unique'
  const corrupted = random() < 0.12
  const base = bases[Math.floor(random() * bases.length)]!
  const unique = isUnique ? UNIQUES[Math.floor(random() * UNIQUES.length)]! : null
  // Good items are few, and most of what is listed is somewhere in the middle.
  const luck = between(random, 0.6, 2)
  const many = isUnique ? 3 : 2 + Math.floor(random() * (kind === 'jewel' ? 3 : 4))
  const chosen = isUnique
    ? mods
    : mods
        .map((mod) => ({ mod, at: random() / (mod[3] + 0.6) }))
        .toSorted((a, b) => a.at - b.at)
        .slice(0, many)
        .map(({ mod }) => mod)
  let score = 0
  const lines = chosen.map(([template, low, high, , step]) => {
    const [from, to] = isUnique
      ? ({ '+# to maximum Life': [40, 80], '+#% to Fire Resistance': [10, 30] }[template] ?? [
          6, 15
        ])
      : [low, high]
    const roll = isUnique ? random() : random() ** luck
    const whole = Math.round(from! + (to! - from!) * roll)
    const value = step ? Math.round(whole / step) * step : whole
    const exact = (value - from!) / (to! - from!)
    score += (wants.get(template) ?? 0) * pays(exact) * (isUnique ? 0.35 : 1)
    return lineOf(template, value, [from!, to!], kind === 'jewel' || isUnique ? 1 : TIERS)
  })
  const equipment: Record<string, number> = {}
  const quality = random() < 0.4 ? 20 : Math.floor(random() * 20)
  const hasRune = random() < 0.4
  const shown: string[] = []
  const runes: string[] = []
  const own: Line[] = [...lines]
  if (shield) {
    const [least, most] = shield
    const more = Math.round(100 * random() ** luck)
    const plain = between(random, least, most)
    const whole = plain * (1 + more / 100)
    const withRune = hasRune ? plain * (1 + (more + 20) / 100) : whole
    score += 1.1 * (wants.get('defence') ?? 1) * pays(Math.min(1, whole / (most * 1.8)))
    if (more > 5) {
      own.push(lineOf('#% increased Energy Shield', more, [0, 100]))
    }
    equipment.es = Math.floor(withRune * 1.2)
    shown.push(
      `Quality: +${quality}% (augmented)`,
      `Energy Shield: ${Math.floor(withRune * (1 + quality / 100))} (augmented)`
    )
    if (hasRune) {
      runes.push('20% increased Armour, Evasion and Energy Shield (rune)')
    }
  }
  if (weapon) {
    const more = Math.round(170 * random() ** luck)
    const fire = random() < 0.35 ? Math.round(between(random, 10, 120)) : 0
    const plain = between(random, 25, 75)
    const speed = 1.2
    const physical = plain * (1 + more / 100)
    const withRune = hasRune ? plain * (1 + (more + 20) / 100) : physical
    const damage = (physical * 1.2 + fire) * speed
    score += 4.2 * (wants.get('damage') ?? 1) * pays(Math.min(1, damage / 340))
    own.push(lineOf('#% increased Physical Damage', Math.max(1, more), [1, 170]))
    if (fire > 0) {
      own.push(lineOf('Adds # to # Fire Damage', fire, [10, 120]))
    }
    equipment.pdps = withRune * 1.2 * speed
    equipment.dps = equipment.pdps + fire * speed
    const hit = withRune * (1 + quality / 100)
    shown.push(
      `Quality: +${quality}% (augmented)`,
      `Physical Damage: ${Math.round(hit * 0.7)}-${Math.round(hit * 1.3)} (augmented)`,
      ...(fire > 0
        ? [`Fire Damage: ${Math.round(fire * 0.6)}-${Math.round(fire * 1.4)} (augmented)`]
        : []),
      `Attacks per Second: ${speed.toFixed(2)}`
    )
    if (hasRune) {
      runes.push('20% increased Physical Damage (rune)')
    }
  }
  // Mods that go together are worth more than their sum. A unique hides nothing the search cannot ask.
  const taste = Math.exp(bell(random) * (unique ? 0.08 : league.taste))
  const worth =
    (unique ? unique[1] * Math.exp(score) : 0.6 * Math.exp(score * 1.75)) *
    taste *
    (corrupted ? 0.75 : 1)
  const level = 40 + Math.floor(random() * 40)
  const name = unique ? unique[0] : 'Doom Loop'
  const text = [
    `Item Class: ${itemClass}\nRarity: ${unique ? 'Unique' : 'Rare'}\n${name}\n${base}`,
    ...(shown.length > 0 ? [shown.join('\n')] : []),
    `Requires: Level ${level}`,
    'Item Level: 80',
    ...(runes.length > 0 ? [runes.join('\n')] : []),
    own.map((line) => line.text).join('\n'),
    ...(corrupted ? ['Corrupted'] : [])
  ].join('\n--------\n')
  return {
    kind,
    name: unique && name,
    base,
    rarity: unique ? 'Unique' : 'Rare',
    corrupted,
    level,
    lines: own,
    equipment,
    worth,
    text,
    gives: adValues(
      own.map((line) => ({ text: line.text, kind: 'explicit', stat: null })),
      equipment
    )
  }
}
