import { POE2_PICTURES_CHANNELS } from '../../../shared/poe2/game-pictures'
import { POE2_WINDOWS_CHANNELS } from '../../../shared/poe2/windows/windows-state'

/** The pages of the second screen, the mini window and the answer over the game, from when each is made. Apart from the
 *  windows themselves, so that whoever guards the channels does not load them. */
const pages = new WeakSet<object>()

export function noteSmallWindow(page: object): void {
  pages.add(page)
}

const OWN: ReadonlySet<string> = new Set([
  POE2_WINDOWS_CHANNELS.look,
  POE2_WINDOWS_CHANNELS.ask,
  POE2_WINDOWS_CHANNELS.act,
  POE2_WINDOWS_CHANNELS.tree,
  POE2_PICTURES_CHANNELS.get
])

/** Each channel of the app still says who may use it; this one says no before any of them. */
export const isBeyondSmallWindow = (page: object, channel: string): boolean =>
  pages.has(page) && !OWN.has(channel)
