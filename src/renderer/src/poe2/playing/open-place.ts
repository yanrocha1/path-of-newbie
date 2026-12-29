import type { PlayingPlace } from '../../../../shared/poe2/windows/playing-acts'
import { turnCopyOn } from '../live/play-beside'
import { openTab } from '../shell/shell-place'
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
  // The last values are the first thing of that tab.
  openTab(place === 'values' ? 'shop' : place)
}
