import type { PlayingAct } from '../../../../shared/poe2/windows/playing-acts'
import { askInConversation } from '../chat/ask-in-conversation'
import { searchLike } from '../copied-item/copied-item-store'
import { askAboutCopied } from '../copied-item/copied-question'
import { useLastCopied } from '../copied-item/last-copied'
import type { Poe2Texts } from '../i18n/texts'
import { placeJewel } from '../live/own-jewels'
import { wearThere } from '../live/own-pieces-store'

/** What the panel presses on the copied item. False for the rest. */
export function actOnCopied(asked: PlayingAct, texts: Poe2Texts): boolean {
  if (
    asked.name !== 'playing-copied' &&
    asked.name !== 'playing-wear' &&
    asked.name !== 'playing-jewel'
  ) {
    return false
  }
  const { card } = useLastCopied.getState()
  if (card?.id !== asked.id) {
    return true
  }
  if (asked.name === 'playing-jewel') {
    void placeJewel(card)
  } else if (asked.name === 'playing-wear') {
    // Its card then only offers the other places.
    void wearThere(card, asked.slot)
  } else if (asked.what === 'ask') {
    askInConversation(askAboutCopied(card, texts))
  } else {
    searchLike(card)
  }
  return true
}
