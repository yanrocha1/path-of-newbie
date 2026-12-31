import { sameItem } from '../../../shared/poe2/copied-item'
import {
  isOwnSlot,
  OWN_SLOTS,
  type OwnPieces,
  type OwnSlot,
  type SeenPiece
} from '../../../shared/poe2/live'
import { seen, type Pile } from './piece-piles'

const MOST = 4
const HANDS: readonly OwnSlot[] = OWN_SLOTS.filter((slot) => slot.startsWith('Weapon'))

/** The weapons another one took the place of, the last first, without those worn now. One that was only
 *  taken off, or passed to another place, is not among them. */
function displacedIn({ now, before }: Pile): readonly SeenPiece[] {
  const known = Object.values(now).filter((text) => text !== undefined)
  const found: SeenPiece[] = []
  let next = now
  for (const { texts } of before) {
    for (const { slot, text, ...head } of seen({ now: texts, before: [] })) {
      const hand = HANDS.find((one) => one === slot)
      const after = hand && next[hand]
      if (hand && text && after && ![after, ...known].some((one) => sameItem(one, text))) {
        known.push(text)
        found.push({ ...head, slot: hand, text })
      }
    }
    next = texts
  }
  return found.slice(0, MOST)
}

export const wornAndDisplaced = (
  pile: Pile
): Required<Pick<OwnPieces, 'worn' | 'displaced'>> & Pick<OwnPieces, 'bare'> => ({
  ...(pile.bare && { bare: pile.bare }),
  worn: seen(pile).filter((one): one is SeenPiece => isOwnSlot(one.slot)),
  displaced: displacedIn(pile)
})
