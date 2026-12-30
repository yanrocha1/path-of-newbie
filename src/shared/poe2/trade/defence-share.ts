import type { CopiedKind } from '../copied-item/item-text'
import type { ItemLines } from './copied-lines'
import ceilings from './defence-ceiling.json'
import { readLine } from './trade-stats'

export const DEFENCES = ['ar', 'ev', 'es'] as const
export type Defence = (typeof DEFENCES)[number]
export type DefenceKind = keyof typeof ceilings

/** How near a piece is to the best of its type: the best base with the best lines, 20 of quality and full
 *  runes. Above 100 it has what a common one cannot: an extra socket, a corruption or Sanctified. */
export type DefenceShare = {
  readonly kind: DefenceKind
  readonly of: readonly Defence[]
  readonly percent: number
  /** The same beside the best with every line for defence, whatever takes the place of one. */
  readonly ofAll: number
  /** Its movement speed or its Spirit takes the place of a line of defence, and so it does in the best one. */
  readonly isTaken: boolean
}

type Ceiling = Partial<Record<Defence, number>> & {
  /** With three defences no piece has the most of each: how much of them the best one has. */
  readonly share?: number
}
type Ceilings = Readonly<Record<string, { readonly all: Ceiling; readonly taken?: Ceiling }>>

const QUALITY = 20
const SPEED = /^#% increased movement speed$/
const SPIRIT = /^# to spirit$/
/** A rune that gives a little of the three to any base: nobody can tell of which type the base is. */
const OF_ANY_TYPE = /^# to (?:armour|evasion rating)$/

export function speedIn(lines: readonly string[]): number {
  return lines.reduce((most, line) => {
    const { shape, numbers } = readLine(line)
    return SPEED.test(shape) ? Math.max(most, numbers[0] ?? 0) : most
  }, 0)
}

const isDefenceKind = (kind: CopiedKind | null): kind is DefenceKind =>
  kind !== null && kind in ceilings

/** `shown` is as if it had 20 of quality, and `lines` are its own mods. Null for what has no such defence. */
export function shareOf(
  kind: CopiedKind | null,
  shown: ItemLines['defences'],
  lines: readonly string[]
): DefenceShare | null {
  const of = DEFENCES.filter((one) => shown[one] > 0)
  if (!isDefenceKind(kind) || of.length === 0) {
    return null
  }
  const types: Ceilings = ceilings[kind]
  const { all, taken } = types[of.join(' ')]!
  const isTaken =
    taken !== undefined &&
    (kind === 'boots'
      ? speedIn(lines) > 0
      : lines.some((line) => SPIRIT.test(readLine(line).shape)))
  const beside = (top: Ceiling): number =>
    Math.floor(
      (100 * of.reduce((sum, one) => sum + shown[one] / top[one]!, 0)) /
        (of.length * (top.share ?? 1))
    )
  return { kind, of, percent: beside(isTaken ? taken : all), ofAll: beside(all), isTaken }
}

const isMeasured = ({ rarity, unidentified, runes }: ItemLines): boolean =>
  rarity === 'Rare' &&
  !unidentified &&
  !runes.some((line) => OF_ANY_TYPE.test(readLine(line).shape))

/** Of a copied rare, how much of the most its type can have. */
export function defenceShare(item: ItemLines): DefenceShare | null {
  if (!isMeasured(item)) {
    return null
  }
  // More than 20 comes down too: the best it is compared with has no more.
  const at20 = (100 + QUALITY) / (100 + item.quality)
  const { ar, ev, es } = item.defences
  return shareOf(item.kind, { ar: ar * at20, ev: ev * at20, es: es * at20 }, item.mods)
}
