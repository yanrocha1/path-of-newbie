import type { Poe2LineRole, Poe2WishGain } from '../engine/piece-wishes'
import type { Poe2MeasuredChange } from '../engine/upgrade-values'
import { worthOf } from './gain'
import { changeIn, PLAIN, resistanceGain, WORTH_LOOKING, worthGain } from './wish-gain'
import type { WishesTried } from './piece-wishes'

/** The worn piece without one of its lines, measured whole. */
export type WithoutLine = Poe2MeasuredChange & {
  readonly line: string
  /** The number of the line, and the one a realistic piece has there at the level of the person. */
  readonly value?: number
  readonly usual?: { readonly line: string; readonly value: number }
  /** Only the numbers that changed. */
  readonly after: Readonly<Record<string, number>>
}

/** Under half of what a realistic piece has, the line is weak even when it helps. */
const SMALL = 0.5
/** In damage and toughness together: a line that gives more is never said to help little. */
const LITTLE = 0.03
/** The numbers the app tells the worth of. */
const VALUED =
  /^(?:hits|damage|toughness|=(?:Life|EnergyShield|TotalDPS|TotalEHP|EffectiveMovementSpeedMod|\w+Resist))$/
const isValued = (name: string): boolean => VALUED.test(name)
/** Nothing stops working without them, so what they give is left over. */
const isResource = (name: string): boolean =>
  /^(?:\+\w+|spiritLeft|=(?:Mana|ManaRegenRecovery|Spirit))$/.test(name)
const ASKED = ['spirit', 'str', 'dex', 'int'] as const
const less = (by: number | null): number | null => (by === null ? null : 0 - by)

/** What is lost without a line is what the line gives: the same measure, the other way round. */
function roleOf(
  all: Pick<WishesTried, 'before' | 'minion' | 'skill'>,
  { line, gain, lacks, after, value, usual }: WithoutLine
): Poe2LineRole {
  const { before, minion } = all
  const gives = {
    gain: {
      ...gain,
      damage: less(gain.damage),
      hits: less(gain.hits),
      toughness: less(gain.toughness)
    },
    after: Object.fromEntries(
      Object.entries(after).map(([name, without]) => {
        const now = before[name] ?? 0
        return [name, now + now - without]
      })
    )
  }
  const worth = worthOf(gives.gain, 'both', minion)
  const asked = lacks && ASKED.find((one) => (lacks[one] ?? 0) > 0)
  if (asked) {
    return { line, is: 'holds', gives: null, asked, worth }
  }
  const resistance = resistanceGain(all, gives, ['fire', 'cold', 'lightning'])
  const speed = changeIn(all, gives, '=EffectiveMovementSpeedMod')
  const held: Poe2WishGain | null =
    worth >= WORTH_LOOKING
      ? (resistance ?? worthGain(all, gives))
      : (resistance ??
        (speed >= WORTH_LOOKING
          ? { is: 'number', what: ['moveSpeed'], minion: false, by: speed, short: null }
          : null))
  const isKnown = value !== undefined && usual !== undefined
  const changed = Object.keys(after)
  const isSmall = isKnown && value < usual.value * SMALL
  if (isSmall && (held || changed.some(isValued))) {
    return { line, is: 'weak', gives: held, usual: usual.line, worth }
  }
  if (held) {
    return { line, is: 'holds', gives: held, worth }
  }
  if (changed.some(isValued)) {
    // Close to what others have there, it is no weak line for doing little in this character.
    return { line, is: isKnown ? 'holds' : 'weak', gives: null, worth }
  }
  const is = changed.some(isResource)
    ? 'spare'
    : changed.length > 0
      ? 'unknown'
      : PLAIN.test(line)
        ? 'spare'
        : 'silent'
  return { line, is, gives: null, worth }
}

/** What each line of the worn piece does today. */
export const lineRoles = (
  all: Pick<WishesTried, 'before' | 'minion' | 'skill'>,
  without: readonly WithoutLine[]
): readonly Poe2LineRole[] => without.map((one) => roleOf(all, one))

/** Whether the line may give its place to what is worth `better`. One that holds the piece does not: only
 *  one nobody knows the usual number of, that gives next to nothing beside the other. */
export const mayGo = (
  { is, gives, asked, worth }: Poe2LineRole,
  { value, usual }: WithoutLine,
  better: number
): boolean =>
  is === 'weak' ||
  is === 'spare' ||
  (is === 'holds' &&
    !asked &&
    gives !== null &&
    (gives.is === 'share' ||
      (gives.is === 'number' &&
        gives.what.every((what) => what === 'life' || what === 'shield'))) &&
    (value === undefined || usual === undefined) &&
    worth < LITTLE &&
    worth * 2 < better)
