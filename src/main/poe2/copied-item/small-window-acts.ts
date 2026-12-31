import { POE2_COPIED_ITEM_CHANNELS, type CopiedItemWanted } from '../../../shared/poe2/copied-item'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { TradeValueDesk } from '../trade-value'
import { showApp } from '../windows/glance-window'
import { feedWholeSearch, onCopiedItemAct } from '../windows/poe2-windows'
import { linesToAdjust } from './adjusted-lines'
import type { createCopiedItemDesk } from './copied-item-desk'

/** What is pressed in the windows beside the app's. */
export function followSmallWindows(
  desk: Pick<ReturnType<typeof createCopiedItemDesk>, 'card' | 'dismiss' | 'wholeOf' | 'adjust'>,
  values: () => Pick<TradeValueDesk, 'linesOf'> | null
): void {
  feedWholeSearch({
    card: desk.card,
    // The lines are of the item, and the site is asked nothing for them.
    linesOf: async (card) => {
      const known = values()
      return known && linesToAdjust(card, known, true)
    },
    begin: desk.wholeOf,
    search: (id, choice) => void desk.adjust(id, choice)
  })
  // They only say what was pressed; the app's own window writes and opens.
  onCopiedItemAct((act) => {
    const { name, id } = act
    if (name === 'item-dismiss') {
      desk.dismiss(id)
    } else if (desk.card()?.id === id) {
      const wanted: CopiedItemWanted =
        name === 'item-wear'
          ? { id, what: 'wear', slot: act.slot }
          : { id, what: name === 'item-ask' ? 'ask' : 'search' }
      // A search opens the person's browser, and the app would come over it. A piece kept as worn
      // leaves the person in the game.
      if (wanted.what === 'ask') {
        showApp()
      }
      sendToTrustedUIRenderer(POE2_COPIED_ITEM_CHANNELS.wanted, wanted)
    }
  })
}
