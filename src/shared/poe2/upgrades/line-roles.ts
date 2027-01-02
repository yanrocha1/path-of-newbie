import type { Poe2LineRole, Poe2PieceWish, Poe2WishGain } from '../engine/piece-wishes'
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
  if (held && value !== undefined && usual && value < usual.value * SMALL) {
    return { line, is: 'weak', gives: held, usual: usual.line, worth }
  }
  if (held) {
    return { line, is: 'holds', gives: held, worth }
  }
  const is = Object.keys(after).length > 0 ? 'weak' : PLAIN.test(line) ? 'spare' : 'silent'
  return { line, is, gives: null, worth }
}

/** What each line of the worn piece does today. One that would give its place to something better is
 *  weak, however much it gives. */
export const lineRoles = (
  all: Pick<WishesTried, 'before' | 'minion' | 'skill'>,
  without: readonly WithoutLine[],
  wishes: readonly Poe2PieceWish[]
): readonly Poe2LineRole[] =>
  without.map((one) => {
    const role = roleOf(all, one)
    return role.is === 'holds' && wishes.some(({ instead }) => instead === role.line)
      ? { ...role, is: 'weak' }
      : role
  })
