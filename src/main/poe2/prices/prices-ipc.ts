import { app, ipcMain } from 'electron'
import { POE2_PRICES_CHANNELS } from '../../../shared/poe2/prices'
import { isTrustedUIRendererMainFrame, sendToTrustedUIRenderer } from '../../ipc/ui'
import { panelSources } from '../windows/panel-sources'
import { createPriceDesk, type PriceDesk } from './price-desk'
import { fetchPriceFile, priceFileAddress } from './price-fetch'
import { readPriceMemory, savePriceMemory } from './price-memory'

/** The window only hears of prices: it never says an address, nor which item it looks at. */
export function registerPoe2Prices(folder: () => string): PriceDesk {
  const address = priceFileAddress(app.isPackaged, process.env)
  const desk = createPriceDesk({
    fetchFile: address === null ? null : (signal) => fetchPriceFile(address, signal),
    remember: () => readPriceMemory(folder()),
    save: (memory) => savePriceMemory(folder(), memory),
    changed: (prices) => {
      sendToTrustedUIRenderer(POE2_PRICES_CHANNELS.changed, prices)
      panelSources.changed()
    }
  })
  panelSources.feed({ prices: desk.now })
  desk.start()
  ipcMain.handle(POE2_PRICES_CHANNELS.get, (event) => {
    if (!isTrustedUIRendererMainFrame(event)) {
      throw new Error('Blocked by Path of Newbie: only the app window may do this')
    }
    return desk.get()
  })
  return desk
}
