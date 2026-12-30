import { randomOf } from '../../../../shared/poe2/trade/pretend-kinds.test-support'
import type { Copy } from './copied-text.test-support'
import { drawPiece, type Goal } from './draw-pieces.test-support'
import { drawnFrom, fairPrice, type Reason } from './fair-price.test-support'
import { KINDS, type Piece } from './kinds.test-support'
import { priced, uniquesOf } from './pieces.test-support'

export type Item = {
  readonly id: string
  readonly kind: string
  readonly goal: Goal
  readonly piece: Piece
  readonly copy: Copy
  /** In exalted. */
  readonly fair: number
  readonly why: Reason
}

/** Ten of each kind and two more where they fit, no two meant to be the same thing. Where there are two or three, the kinds take turns. */
const WANTED: readonly (readonly Goal[])[] = [
  ['junk', 'low-level'],
  ['mixed'],
  ['wanted'],
  ['top'],
  ['rare-line'],
  ['corrupted'],
  ['desecrated', 'crafted', 'more-sockets'],
  ['to-finish', 'good-base'],
  ['unique'],
  ['unidentified', 'wanted', 'more-sockets', 'mixed']
]
/** Seen in real pieces of a player: the app asked for all of it and found only a few, all dear. */
const BESIDE: readonly Goal[] = ['weak-beside', 'weak-beside']
const HAS_FEW_LINES = /^(?:flask|charm|relic|tablet|waystone|jewel)$/
/** `round` draws another collection, to see whether it shows an error this one did not. */
export function collectionOf(kinds: readonly string[], round = 1): readonly Item[] {
  return KINDS.flatMap(({ id: kind }, index) =>
    kinds.includes(kind)
      ? [...WANTED, ...(HAS_FEW_LINES.test(kind) ? [] : BESIDE.map((one) => [one]))].map(
          (goals, at): Item => {
            const goal = goals[index % goals.length]
            const own = goal === 'unique' && uniquesOf(kind).length === 0 ? 'crafted' : goal
            const id = `${kind}-${at + 1}-${own}`
            const piece = drawPiece(
              kind,
              own,
              randomOf(Math.floor(drawnFrom(`${id} ${round}`) * 2 ** 31))
            )
            const { price, why } = fairPrice(priced(piece))
            return {
              id,
              kind,
              goal: own,
              piece,
              copy: {
                language: (index + at) % 3 === 0 ? 'pt' : 'en',
                isDetailed: (index + at) % 4 !== 3
              },
              fair: price,
              why
            }
          }
        )
      : []
  )
}
