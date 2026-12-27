import type { Poe2Build } from '../../../shared/poe2/build'
import type { Poe2PieceWishes } from '../../../shared/poe2/engine'
import { onBody, type OwnSlot, type WornPiece } from '../../../shared/poe2/live'
import { levelOfFile, type PieceStatuses } from './wanted-pieces'

/** Whom all of it is for, as they are now. */
export type HelpedPerson = {
  /** Null when the app follows nobody. */
  readonly character: string | null
  /** Changes with the build, also when it comes again. */
  readonly buildKey: string
  readonly build: Poe2Build
  readonly itemSetId: string
  readonly level: number | null
  /** The highest act the game told of: 7 is the endgame. Missing or null while it did not. */
  readonly act?: number | null
  readonly worn: readonly WornPiece[]
}

type Status = Poe2PieceWishes['status']

/** What the engine says of the person's own piece in a place; null when it could not tell. */
export type MeasurePiece = (
  slot: OwnSlot,
  level: number | null,
  signal: AbortSignal
) => Promise<Status | null>

const MOST_KNOWN = 200

/** Each piece is measured once for some levels: it is the engine's slowest answer. */
export function pieceStatuses(measure: MeasurePiece) {
  const known = new Map<string, Status>()
  async function of(
    who: HelpedPerson,
    slots: readonly OwnSlot[],
    signal: AbortSignal
  ): Promise<PieceStatuses> {
    const found: Partial<Record<OwnSlot, Status>> = {}
    for (const { slot, text } of onBody(who.worn)) {
      if (signal.aborted) {
        break
      }
      if (!slots.includes(slot)) {
        continue
      }
      const piece = JSON.stringify([who.buildKey, who.itemSetId, slot, text])
      const now = `${piece}${who.level === null ? '' : levelOfFile(who.level)}`
      const status = known.get(now) ?? (await measure(slot, who.level, signal).catch(() => null))
      if (status && status !== 'not-measured') {
        known.set(now, status)
        // By the piece alone too: when the engine cannot tell now, what it said last still helps.
        known.set(piece, status)
      }
      const said = status && status !== 'not-measured' ? status : known.get(piece)
      if (said) {
        found[slot] = said
      }
    }
    for (const old of [...known.keys()].slice(0, Math.max(0, known.size - MOST_KNOWN))) {
      known.delete(old)
    }
    return found
  }
  return { of, forget: (): void => known.clear() }
}
