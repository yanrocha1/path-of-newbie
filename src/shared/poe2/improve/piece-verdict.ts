import type { Poe2LineRole, Poe2PieceWish, Poe2PieceWishes } from '../engine/piece-wishes'
import type { TradeQuery } from '../trade/trade-link'

/** What the engine measured of one worn piece, for the board. Of the place named as the engine does. */
export type PieceReport = {
  readonly slot: string
  readonly status: Poe2PieceWishes['status']
  readonly lines: readonly Poe2LineRole[]
  readonly wishes: readonly Poe2PieceWish[]
  /** How many more lines the piece takes. */
  readonly free: number
  readonly search: TradeQuery | null
  /** The main skill deals no damage with this set of weapons. */
  readonly idle?: true
}

/** Read from the piece itself: nothing here is measured. */
export type PieceSpace = {
  /** Sockets with nothing in them, only when the text of the game leaves no doubt. */
  readonly sockets: number
  /** How much is left to the quality anyone can give; 0 where quality does nothing for the piece. */
  readonly quality: number
}
export const NO_SPACE: PieceSpace = { sockets: 0, quality: 0 }

export type PieceVerdict =
  | 'good'
  | 'better'
  | 'first'
  | 'empty'
  | 'unseen'
  | 'unmeasured'
  | 'waiting'

export type VerdictWhy =
  | { readonly is: 'held'; readonly by: Poe2LineRole }
  /** The same line, with a low number. */
  | { readonly is: 'low'; readonly line: string }
  | { readonly is: 'weak'; readonly line: string }
  | { readonly is: 'spare'; readonly line: string }
  | { readonly is: 'line'; readonly free: number }
  | { readonly is: 'socket'; readonly free: number }
  | { readonly is: 'quality'; readonly left: number }
  /** Everything that would help takes something else away. */
  | { readonly is: 'costs' }
  | { readonly is: 'full' }
  /** What the step is for is in none of its lines. */
  | { readonly is: 'asked' }
  | { readonly is: 'unique' }
  | { readonly is: 'bare' }
  /** A build that names no piece there, which is not the same as none. */
  | { readonly is: 'not-in-build' }
  | { readonly is: 'copy' }
  | { readonly is: 'copy-jewel' }
  | { readonly is: 'looking' }
  | { readonly is: 'ask' }
  | { readonly is: 'without-pieces' }
  | { readonly is: 'without-damage' }
  | { readonly is: 'idle' }
  /** Flasks and charms: the engine has no numbers for their lines. */
  | { readonly is: 'kind' }
  | { readonly is: 'failed' }

export type Judged = { readonly verdict: PieceVerdict; readonly why: VerdictWhy }

export type PieceKnown = {
  readonly slot: string
  readonly is: 'worn' | 'bare' | 'unknown' | 'not-said'
  readonly report: PieceReport | null
  readonly space: PieceSpace
  /** The step that asks for another piece here, with what was measured for it. */
  readonly step: { readonly isFirst: boolean; readonly wishes: readonly Poe2PieceWish[] } | null
  readonly search: 'none' | 'working' | 'done'
  /** Other pieces the app was not told of: the numbers would be of somebody else. */
  readonly lacksPieces: boolean
  readonly knowsDamage: boolean
}

const UNMEASURED_KIND = /^(?:Flask|Charm) /
const sizeOf = ({ gives }: Poe2LineRole): number =>
  gives === null
    ? 0
    : gives.is === 'share'
      ? gives.by * 100
      : gives.is === 'number'
        ? gives.by
        : 1000

/** The line whose loss costs the most, damage and toughness before the rest. */
const holder = (lines: readonly Poe2LineRole[]): Poe2LineRole | null =>
  lines
    .filter(({ is }) => is === 'holds')
    .toSorted((a, b) => b.worth - a.worth || sizeOf(b) - sizeOf(a))[0] ?? null

const spaceWhy = ({ sockets, quality }: PieceSpace): VerdictWhy | null =>
  sockets > 0
    ? { is: 'socket', free: sockets }
    : quality > 0
      ? { is: 'quality', left: quality }
      : null

/** Why there is something to gain: the line that gives it room, or the room itself. */
function wantingWhy({ lines, wishes, free }: PieceReport, space: PieceSpace): VerdictWhy {
  const [first] = wishes
  if (first?.instead) {
    const { instead } = first
    const role = lines.find(({ line }) => line === instead)
    return first.better
      ? { is: 'low', line: instead }
      : { is: role?.is === 'spare' ? 'spare' : 'weak', line: instead }
  }
  return free > 0 ? { is: 'line', free } : (spaceWhy(space) ?? { is: 'asked' })
}

/** What the page says of one place. A piece is good or wanting only by what was measured with it on. */
export function judgePiece(known: PieceKnown): Judged {
  const { slot, is, report, space, step, search, lacksPieces, knowsDamage } = known
  const unmeasured = (why: VerdictWhy): Judged => ({ verdict: 'unmeasured', why })
  if (is === 'unknown') {
    return { verdict: 'unseen', why: { is: slot.startsWith('Jewel') ? 'copy-jewel' : 'copy' } }
  }
  if (is === 'not-said' && !step) {
    return unmeasured({ is: 'not-in-build' })
  }
  if (is === 'bare' || is === 'not-said') {
    return { verdict: step?.isFirst ? 'first' : 'empty', why: { is: 'bare' } }
  }
  if (UNMEASURED_KIND.test(slot)) {
    return unmeasured({ is: 'kind' })
  }
  if (!report) {
    return search === 'working'
      ? { verdict: 'waiting', why: { is: 'looking' } }
      : search === 'none'
        ? { verdict: 'waiting', why: { is: 'ask' } }
        : unmeasured({ is: lacksPieces ? 'without-pieces' : 'failed' })
  }
  if (report.idle) {
    return unmeasured({ is: 'idle' })
  }
  if (report.status === 'unique' || report.status === 'not-measured') {
    return unmeasured({ is: report.status === 'unique' ? 'unique' : 'failed' })
  }
  if (step && step.wishes.length > 0) {
    return {
      verdict: step.isFirst ? 'first' : 'better',
      why: wantingWhy({ ...report, wishes: step.wishes }, space)
    }
  }
  if (!knowsDamage && slot.startsWith('Weapon 1')) {
    return unmeasured({ is: 'without-damage' })
  }
  if (report.status === 'wishes') {
    return { verdict: 'better', why: wantingWhy(report, space) }
  }
  const left = spaceWhy(space)
  if (left) {
    return { verdict: 'better', why: left }
  }
  const by = holder(report.lines)
  return {
    verdict: 'good',
    why: by ? { is: 'held', by } : { is: report.status === 'costs' ? 'costs' : 'full' }
  }
}
