import type { Poe2EngineUnavailableReason } from '../../../shared/poe2/engine'
import type { OwnPlace } from '../../../shared/poe2/live'
import { readCopiedPiece, type CopiedPiece } from '../engine/build-copied-piece'
import { GAVE_WAY, type Patience, type PatientLoan } from '../engine/pob-engine-loan'
import type { PobEngineService } from '../engine/pob-engine-service'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'

export type MeasuredAside = {
  readonly piece: CopiedPiece
  /** Everything known of the person was in it. */
  readonly isWhole: boolean
}

type Asked = {
  readonly text: string
  readonly own: OwnForCopied
  readonly places: readonly OwnPlace[]
  readonly patience: Patience
}

class Interrupted extends Error {}

/** Measures an item on somebody who is not in play, one build in the engine at a time and the person
 *  back after it. Who copies an item meanwhile waits only for the question being answered, or for the
 *  load, which cannot be cut in the middle; then this begins again. Null when it was no longer wanted,
 *  or has nothing sure to compare with. */
export async function measureAside(
  service: Pick<PobEngineService, 'borrowAside'>,
  asked: Asked
): Promise<MeasuredAside | null | { readonly reason: Poe2EngineUnavailableReason }> {
  const { text, own, places, patience } = asked
  const { signal } = patience
  const { open, dress } = dressedAs(own)
  const isMine = places.some((slot) => own.pieces.some((piece) => piece.slot === slot))
  const loan: PatientLoan<MeasuredAside | null> = async (engine, xml, isAwaited) => {
    if (signal.aborted) {
      return null
    }
    await open(engine, xml)
    const worn = isAwaited() ? [] : await dress(engine, isAwaited)
    if (isAwaited()) {
      return GAVE_WAY
    }
    // A piece of theirs the engine could not read left the one of the build there.
    const only = isMine ? places.filter((slot) => worn.includes(slot)) : places
    if (only.length === 0) {
      return null
    }
    try {
      const piece = await engine.read((send) =>
        readCopiedPiece(
          (body) => {
            if (signal.aborted || isAwaited()) {
              throw new Interrupted()
            }
            return send(body)
          },
          text,
          only
        )
      )
      return { piece, isWhole: worn.length === own.pieces.length }
    } catch (error) {
      if (error instanceof Interrupted) {
        return signal.aborted ? null : GAVE_WAY
      }
      throw error
    }
  }
  const found = await service.borrowAside(loan, patience).catch((error: unknown) => {
    if (signal.aborted) {
      return null
    }
    throw error
  })
  if (found && 'reason' in found && found.reason === 'engine-error' && own.points) {
    // What fails only with their own tree may still be measured with the one of the build.
    const again = await measureAside(service, { ...asked, own: { ...own, points: null } })
    return again && 'piece' in again ? { ...again, isWhole: false } : again
  }
  return found
}
