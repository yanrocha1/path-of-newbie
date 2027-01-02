import { POE2_COPIED_ITEM_CHANNELS, type CopiedItemWanted } from '../../../shared/poe2/copied-item'
import { sendToTrustedUIRenderer } from '../../ipc/ui'
import type { TradeValueDesk } from '../trade-value'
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
      return known && linesToAdjust(card, known)
    },
    opened: desk.wholeOf,
    search: (id, choice) => void desk.adjust(id, choice)
  })
  // They only say what was pressed; the app's own window writes and opens.
  onCopiedItemAct((act) => {
    const { name, id } = act
    if (name === 'item-dismiss') {
      desk.dismiss(id)
    } else if (desk.card()?.id === id) {
      // The app stays behind: the search opens the person's browser.
      const wanted: CopiedItemWanted = { id, what: 'search' }
      sendToTrustedUIRenderer(POE2_COPIED_ITEM_CHANNELS.wanted, wanted)
    }
  })
}
