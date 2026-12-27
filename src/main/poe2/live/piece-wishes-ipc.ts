import { ipcMain } from 'electron'
import {
  POE2_ENGINE_CHANNELS,
  type Poe2PhaseReading,
  type Poe2WishesOfPiece
} from '../../../shared/poe2/engine'
import { validatePieceWishesInput } from '../engine/pob-engine-ipc'
import type { PobEngineService } from '../engine/pob-engine-service'
import { onlyApp, quietly } from './live-ipc-guards'
import type { ownWishes } from './own-wishes'

/** What to look for in one place: in the person's own piece when they said which it is, and otherwise
 *  in the build's, and the answer says which. */
export function registerPieceWishes(
  { readings }: { readonly readings: Pick<PobEngineService['readings'], 'pieceWishes'> },
  ofOwn: ReturnType<typeof ownWishes>
): void {
  let last: AbortController | null = null
  ipcMain.handle(
    POE2_ENGINE_CHANNELS.pieceWishes,
    async (event, raw: unknown): Promise<Poe2PhaseReading<Poe2WishesOfPiece>> => {
      onlyApp(event)
      const asked = validatePieceWishesInput(raw)
      last?.abort()
      const { signal } = (last = new AbortController())
      const mine = await quietly(ofOwn(asked, signal))
      if (mine) {
        return mine
      }
      const reading = await readings.pieceWishes(asked, signal)
      return reading.status === 'calculated'
        ? { ...reading, values: { ...reading.values, own: null } }
        : reading
    }
  )
}
