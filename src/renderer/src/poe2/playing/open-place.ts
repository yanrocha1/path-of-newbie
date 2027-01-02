import type { PlayingPlace } from '../../../../shared/poe2/windows/playing-acts'
import { showSockets } from '../live/own-jewels'
import { turnCopyOn } from '../live/play-beside'
import { openTab } from '../shell/shell-place'
import { useShopPlace } from '../shopping/shop-place'
import { useFollowOffer } from './follow-offer'

/** Where a button of the panel leads. */
export function openPlace(place: Exclude<PlayingPlace, 'pieces' | 'match-game'>): void {
  if (place === 'copied-setting') {
    turnCopyOn()
    return
  }
  if (place === 'sockets') {
    return showSockets()
  }
  if (place === 'follow-game') {
    return useFollowOffer.getState().turnOn?.()
  }
  // They open over that tab.
  useShopPlace.setState({ showsValues: place === 'values' })
  openTab(place === 'values' ? 'shop' : place)
}
