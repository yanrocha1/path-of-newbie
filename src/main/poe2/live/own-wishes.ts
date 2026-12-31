import { headOfItem } from '../../../shared/poe2/copied-item'
import type {
  Poe2PhaseReading,
  Poe2PieceWishesRequest,
  Poe2WishesOfPiece
} from '../../../shared/poe2/engine'
import { leftAt } from '../../../shared/poe2/leveling/person-rewards'
import type { OwnPlace } from '../../../shared/poe2/live'
import { findPieceWishes } from '../engine/build-piece-wishes'
import type { DressedBuild } from '../engine/pob-engine-loan'
import type { PobEngineService } from '../engine/pob-engine-service'
import { phaseSelectionKey } from '../engine/pob-engine-summary-sync'
import { dressedAs } from './dress-engine'
import type { OwnForCopied } from './own-copied'

/** What to look for in a piece the person said they wear, on the person as they are now: the same one a
 *  copied item is compared with. Null when they said nothing of that place. */
export function ownWishes(
  service: Pick<PobEngineService, 'readAs'>,
  /** Null while the build on the screens is not the one being played. */
  own: () => Promise<OwnForCopied | null>
) {
  return async (
    { slot, level: shown }: Poe2PieceWishesRequest,
    signal?: AbortSignal
  ): Promise<Poe2PhaseReading<Poe2WishesOfPiece> | null> => {
    const has = await own()
    const piece = has?.pieces.find((one) => one.slot === slot)
    if (!has || !piece) {
      return null
    }
    const head = headOfItem(piece.text)
    const asked = { slot, level: has.level ?? shown }
    const measure = async (person: OwnForCopied): Promise<Poe2PhaseReading<Poe2WishesOfPiece>> => {
      const dressed: DressedBuild<readonly OwnPlace[]> = {
        ...dressedAs(person),
        serves: (mine) => mine.includes(piece.slot)
      }
      const reading = await service.readAs(dressed, (send) => findPieceWishes(send, asked), signal)
      return reading.status === 'calculated'
        ? {
            status: 'calculated',
            phaseKey: phaseSelectionKey(dressed.phase),
            values: {
              ...reading.values,
              own: {
                head,
                ...(person.lent && { lent: true as const }),
                ...(person.rewards && { rewardsLeft: leftAt(person.rewards, person.level) })
              }
            }
          }
        : reading
    }
    const found = await measure(has)
    // What fails only with the person's own tree may still be measured with the one of the build.
    return has.points && found.status === 'not-calculated' && found.reason === 'engine-error'
      ? measure({ ...has, points: null, lent: true })
      : found
  }
}
