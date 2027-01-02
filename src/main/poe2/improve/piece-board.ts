import type {
  Poe2ItemModValues,
  Poe2PhaseReading,
  Poe2PieceWishes
} from '../../../shared/poe2/engine'
import { shownNumbers } from '../../../shared/poe2/engine/shown-numbers'
import type { PieceReport } from '../../../shared/poe2/improve'
import { goalIn, searchFor } from '../../../shared/poe2/improve/piece-steps'
import type { ImproveSubject } from './improve-engine'

export type PieceBoard = {
  readonly wishes: ReadonlyMap<string, Poe2PieceWishes>
  /** Measures one place, once. */
  readonly wishesOf: (slot: string) => Promise<void>
  readonly valuesOf: (slot: string) => Promise<Poe2ItemModValues | null>
  /** What is known so far of each worn piece. */
  readonly pieces: () => readonly PieceReport[]
  /** What no step is about, so it waits for them: the search of each piece, the other set of weapons
   *  and the jewels. */
  readonly finish: (knowsDamage: boolean, told: () => void) => Promise<void>
}

/** The worn equipment as the engine measures it, each piece once for the steps and for the board. */
export function pieceBoard(
  subject: ImproveSubject,
  valued: <T>(work: Promise<Poe2PhaseReading<T>>) => Promise<T | null>,
  signal: AbortSignal
): PieceBoard {
  const wishes = new Map<string, Poe2PieceWishes>()
  const values = new Map<string, Poe2ItemModValues | null>()
  const pieces = new Map<string, PieceReport>()
  const report = (slot: string, more: Partial<PieceReport> = {}): void => {
    const found = wishes.get(slot)
    if (found && (subject.of === 'build' ? !slot.startsWith('Jewel') : subject.wears(slot))) {
      const { status, lines = [], free = 0, wishes: ofSlot } = found
      pieces.set(slot, { slot, status, lines, free, wishes: ofSlot, search: null, ...more })
    }
  }
  const wishesOf = async (slot: string): Promise<void> => {
    if (!wishes.has(slot)) {
      const found = await valued(subject.wishes(slot, null, signal))
      wishes.set(slot, found ?? { status: 'not-measured', wishes: [] })
      report(slot)
    }
  }
  const valuesOf = async (slot: string): Promise<Poe2ItemModValues | null> => {
    if (!values.has(slot)) {
      values.set(slot, await valued(subject.values(slot, signal)))
    }
    return values.get(slot) ?? null
  }
  const withSearch = async (slot: string, knowsDamage: boolean): Promise<void> => {
    const measured = wishes.get(slot)?.status === 'wishes' ? await valuesOf(slot) : null
    if (measured) {
      report(slot, { search: searchFor(measured, goalIn(slot, knowsDamage)) })
    }
  }
  return {
    wishes,
    wishesOf,
    valuesOf,
    pieces: () => [...pieces.values()],
    finish: async (knowsDamage, told) => {
      for (const slot of Array.from(pieces.keys())) {
        if (!slot.startsWith('Jewel')) {
          await withSearch(slot, knowsDamage)
          told()
        }
      }
      const isHand = (slot: string): boolean => slot.startsWith('Weapon')
      const other = subject.apart.some(isHand) ? await valued(subject.otherStats(signal)) : null
      const isIdle = knowsDamage && other !== null && (shownNumbers(other).damage ?? 0) === 0
      for (const slot of subject.apart) {
        if (isHand(slot) && isIdle) {
          wishes.set(slot, { status: 'not-measured', wishes: [] })
          report(slot, { idle: true })
        } else {
          await wishesOf(slot)
          // The site is asked for a jewel by another form, which the app does not write.
          if (isHand(slot)) {
            await withSearch(slot, knowsDamage)
          }
        }
        told()
      }
    }
  }
}
