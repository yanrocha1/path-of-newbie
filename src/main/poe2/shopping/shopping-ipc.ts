import { ipcMain } from 'electron'
import { markRequest, POE2_SHOPPING_CHANNELS } from '../../../shared/poe2/shopping'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import { isOrcaAppWindowRenderer } from '../../ipc/renderer-requests/app-restart-request'
import type { Poe2BuildStore } from '../build/build-store'
import type { WornPiece } from '../../../shared/poe2/live'
import { tradeMarket } from '../trade-tools/trade-tools-door'
import type { MeasureShopper } from './measure-shopper'
import { tellShoppingFrom } from './shopping-ahead'
import { shoppingDesk, type ShoppingDesk } from './shopping-desk'
import { shoppingShelf } from './shopping-shelf'

/** The shopping list of the build on the screens. The window only names a place and the offer it saw
 *  there: no price, address or text comes from it. */
export function registerPoe2Shopping(of: {
  readonly store: Pick<Poe2BuildStore, 'ownFolder' | 'subscribe'>
  readonly measure: MeasureShopper
  readonly worn: () => Promise<readonly WornPiece[]>
  readonly onPieces: (listener: () => void) => void
}): ShoppingDesk {
  const folder = (): Promise<string> => of.store.ownFolder()
  const desk = shoppingDesk({
    shelf: shoppingShelf(folder),
    folder,
    measure: of.measure,
    worn: of.worn,
    gone: (offer) => tradeMarket()?.drop(offer),
    changed: (list) => sendToTrustedUIRenderer(POE2_SHOPPING_CHANNELS.changed, list)
  })
  const look = (): void =>
    void desk
      .look()
      .catch((error: unknown) => console.error('[poe2] the shopping was not read', error))
  of.store.subscribe(look)
  of.onPieces(look)
  tellShoppingFrom(desk)

  ipcMain.handle(POE2_SHOPPING_CHANNELS.get, (event) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for PoE 2 shopping IPC')
    }
    return desk.open()
  })
  ipcMain.handle(POE2_SHOPPING_CHANNELS.mark, (event, raw: unknown, ...rest: unknown[]) => {
    if (!isOrcaAppWindowRenderer(event.sender)) {
      throw new Error('Unauthorized renderer for PoE 2 shopping IPC')
    }
    const request = rest.length === 0 ? markRequest(raw) : null
    if (!request) {
      throw new Error('Invalid PoE 2 shopping request')
    }
    return desk.mark(request)
  })
  return desk
}
