import type { CopiedKind } from '../copied-item/item-text'
import { onEqualFooting } from '../trade/equal-footing'
import type { ItemLines } from '../trade/copied-lines'
import { lineImportance } from '../trade/line-importance'
import { readLine } from '../trade/trade-stats'

/** The one number that makes the price of a piece, always with its quality made equal. */
export const RULING = ['es', 'ar', 'ev', 'pdps'] as const
export type Ruling = (typeof RULING)[number]

/** Pieces are only compared inside one of these: "boots es 30" are boots of energy shield and 30% speed. */
export type Ruled = { readonly curve: string; readonly value: number }

/** Why a piece has no such number. */
export type Unruled =
  /** An accessory, a caster's weapon, a jewel: no number of it orders what people ask. */
  | 'no-ruling-number'
  /** Its defences or its damage are split. */
  | 'mixed'
  /** It has a line that makes a price of its own. */
  | 'other-line'

const ARMOUR: readonly CopiedKind[] = ['body', 'helmet', 'gloves', 'boots']
const PHYSICAL: readonly CopiedKind[] = [
  'quarterstaff',
  'mace',
  'twoHandMace',
  'axe',
  'twoHandAxe',
  'sword',
  'twoHandSword',
  'bow',
  'crossbow',
  'spear',
  'flail',
  'claw',
  'dagger'
]
/** With less than this of the whole in one of them, no single number says what the piece is. */
const MOSTLY = 0.8
/** What makes the ruling number, or, in boots, the curve. */
const IN_THE_NUMBER = /energy shield|armour|evasion|movement speed/
const IN_THE_DAMAGE = /physical damage|attack speed/
const SPEED = /^#% increased movement speed$/
const SPEED_STEPS = [35, 30, 25] as const

export type Numbers = {
  readonly ar: number
  readonly ev: number
  readonly es: number
  readonly pdps: number
  readonly dps: number
}

function speedOf(lines: readonly string[]): number {
  const speed = lines.reduce((most, line) => {
    const { shape, numbers } = readLine(line)
    return SPEED.test(shape) ? Math.max(most, numbers[0] ?? 0) : most
  }, 0)
  return SPEED_STEPS.find((step) => speed >= step) ?? 0
}

function mostOf({ ar, ev, es }: Numbers): readonly [Ruling, number, whole: number] {
  const whole = ar + ev + es
  return es >= ar && es >= ev ? ['es', es, whole] : ar >= ev ? ['ar', ar, whole] : ['ev', ev, whole]
}

/** `lines` are its own mods, without what its runes and its base give. */
export function ruledBy(
  kind: CopiedKind | null,
  numbers: Numbers,
  lines: readonly string[]
): Ruled | Unruled {
  const isArmour = ARMOUR.some((one) => one === kind)
  if (kind === null || (!isArmour && !PHYSICAL.includes(kind))) {
    return 'no-ruling-number'
  }
  const makesIt = isArmour ? IN_THE_NUMBER : IN_THE_DAMAGE
  const isOther = lines.some((line) => {
    const { shape, numbers: said } = readLine(line)
    const value = said.reduce((sum, one) => sum + one, 0) / (said.length || 1)
    return !makesIt.test(shape) && lineImportance({ shape, kind, value }).pays === 'alone'
  })
  if (isOther) {
    return 'other-line'
  }
  const { pdps, dps } = numbers
  const [by, value, whole] = isArmour
    ? mostOf(numbers)
    : (['pdps', pdps, Math.max(dps, pdps)] as const)
  if (!(value > 0) || value < whole * MOSTLY) {
    return 'mixed'
  }
  return { curve: [kind, by, ...(kind === 'boots' ? [speedOf(lines)] : [])].join(' '), value }
}

export function ruledOfItem(item: ItemLines): Ruled | Unruled {
  const { physical, whole, defences } = onEqualFooting(item)
  return ruledBy(item.kind, { ...defences, pdps: physical, dps: whole }, item.mods)
}
