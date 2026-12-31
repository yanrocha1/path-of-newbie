import { ipcMain } from 'electron'
import { POE2_COPIED_ITEM_CHANNELS } from '../../../shared/poe2/copied-item'
import { onlyApp } from '../live/live-ipc-guards'
import type { TradeValueDesk } from '../trade-value'
import { linesToAdjust } from './adjusted-lines'
import type { createCopiedItemDesk } from './copied-item-desk'
import { knownId } from './known-id'

/** The lines, the search by them and the way back: of the app's own window. Over the game only the whole
 *  search has them, by its own door. `values`: null while the site is not asked. */
export function registerAdjusting(
  desk: Pick<ReturnType<typeof createCopiedItemDesk>, 'card' | 'adjust' | 'dropAdjusted'>,
  ready: Promise<unknown>,
  values: () => Pick<TradeValueDesk, 'linesOf'> | null
): void {
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.linesToAdjust, async (event, raw: unknown) => {
    onlyApp(event)
    const id = knownId(raw)
    await ready
    const card = desk.card()
    const known = values()
    return card?.id === id && known ? linesToAdjust(card, known, card.whole) : null
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.adjust, async (event, raw: unknown, choice: unknown) => {
    onlyApp(event)
    const id = knownId(raw)
    await ready
    await desk.adjust(id, choice)
  })
  ipcMain.handle(POE2_COPIED_ITEM_CHANNELS.dropAdjusted, (event, raw: unknown) => {
    onlyApp(event)
    desk.dropAdjusted(knownId(raw))
  })
}
