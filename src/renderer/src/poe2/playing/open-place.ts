import type { PlayingPlace } from '../../../../shared/poe2/windows/playing-acts'
import { turnCopyOn } from '../live/play-beside'
import { showPanel, useShellPlace } from '../shell/shell-place'
import { useShopPlace } from '../shopping/shop-place'
import { useFollowOffer } from './follow-offer'

/** Where a button of the panel leads. */
export function openPlace(place: Exclude<PlayingPlace, 'pieces'>): void {
  if (place === 'copied-setting') {
    turnCopyOn()
    return
  }
  if (place === 'follow-game') {
    return useFollowOffer.getState().turnOn?.()
  }
  // They open over that tab.
  useShopPlace.setState({ showsValues: place === 'values' })
  const tab = place === 'values' ? 'shop' : place
  useShellPlace.setState({ tab, view: 'tabs', chatting: false })
  showPanel()
}
