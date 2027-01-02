import type {
  Poe2ItemModValues,
  Poe2PhaseReading,
  Poe2PieceWishes
} from '../../../shared/poe2/engine'
import type { PieceReport } from '../../../shared/poe2/improve'
import { asJudged } from '../../../shared/poe2/improve/piece-verdict'
import { goalIn, searchFor } from '../../../shared/poe2/improve/piece-steps'
import type { ImproveSubject } from './improve-engine'

export type PieceBoard = {
  readonly wishes: ReadonlyMap<string, Poe2PieceWishes>
  /** The same, without what would take a good line out. */
  readonly judged: () => ReadonlyMap<string, Poe2PieceWishes>
  /** Measures one place, once. */
  readonly wishesOf: (slot: string) => Promise<void>
  readonly valuesOf: (slot: string) => Promise<Poe2ItemModValues | null>
  /** What is known so far of each worn piece. */
  readonly pieces: () => readonly PieceReport[]
  /** What no step is about, so it waits for them: the search of each piece, the jewels and the other
   *  set of weapons. */
  readonly finish: (told: () => void) => Promise<void>
}

/** The worn equipment as the engine measures it, each piece once for the steps and for the board. */
export function pieceBoard(
  subject: ImproveSubject,
  valued: <T>(work: Promise<Poe2PhaseReading<T>>) => Promise<T | null>,
  knowsDamage: () => boolean,
  signal: AbortSignal
): PieceBoard {
  const wishes = new Map<string, Poe2PieceWishes>()
  const values = new Map<string, Poe2ItemModValues | null>()
  const pieces = new Map<string, PieceReport>()
  const report = (slot: string, more: Partial<PieceReport> = {}): void => {
    const raw = wishes.get(slot)
    const found = raw && asJudged(raw, knowsDamage())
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
  const withSearch = async (slot: string): Promise<void> => {
    const measured = pieces.get(slot)?.status === 'wishes' ? await valuesOf(slot) : null
    if (measured) {
      report(slot, { search: searchFor(measured, goalIn(slot, knowsDamage())) })
    }
  }
  return {
    wishes,
    judged: () => new Map([...wishes].map(([slot, one]) => [slot, asJudged(one, knowsDamage())])),
    wishesOf,
    valuesOf,
    pieces: () => [...pieces.values()],
    finish: async (told) => {
      for (const slot of Array.from(pieces.keys())) {
        await withSearch(slot)
        told()
      }
      const isHand = (slot: string): boolean => slot.startsWith('Weapon')
      // The site is asked for a jewel by another form, which the app does not write.
      for (const slot of subject.apart.filter((one) => !isHand(one))) {
        await wishesOf(slot)
        told()
      }
      const hands = subject.apart.filter(isHand)
      if (hands.length === 0) {
        return
      }
      // The last one: it waits for who copies items, for the whole person is put in the engine again.
      const other = await valued(subject.otherHands(knowsDamage(), signal))
      for (const slot of hands) {
        wishes.set(slot, other?.wishes.get(slot) ?? { status: 'not-measured', wishes: [] })
        values.set(slot, other?.values.get(slot) ?? null)
        report(slot, other?.isIdle ? { idle: true } : {})
        await withSearch(slot)
      }
      told()
    }
  }
}
