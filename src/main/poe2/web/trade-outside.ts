import { openInBrowser } from '../sign-in/open-in-browser'
import { sellerLink } from '../trade-tools/seller-links'
import { tellWindow } from './web-questions'

/** The official trade site opens in the person's own browser, never in a page of the app. A page
 *  leads there only with the person's press, and each press leads once: without one it only asks. */

/** As long as Chromium itself trusts a press. */
const PRESS_MS = 5_000
/** A second press of a double click, or a site that insists. */
const SAME_AGAIN_MS = 2_000

/** Until when each page of the Browser tab may still lead out by the person's last press. */
const pressedUntil = new Map<number, number>()
/** When the person last pressed something in each page itself. */
const lastPress = new Map<number, number>()
/** The request each page is following, with its redirects, and whether a press began it. */
const journeys = new Map<number, { request: number; pressed: boolean }>()
let last = { address: '', at: 0 }

/** A tab only opens by a press, however long its first page takes to begin. */
export function openedByPerson(page: number): void {
  pressedUntil.set(page, Infinity)
}

/** A site may work a while on the file it was asked for. */
const FILE_MS = 20_000

/** Whether what the page gives now can be the answer to a press of the person's. */
export function pressedLately(page: number): boolean {
  return Date.now() - (lastPress.get(page) ?? -Infinity) < FILE_MS
}

/** The person pressed something in the page, or a button of the app that moves it. */
export function pressedByPerson(page: number): void {
  if (pressedUntil.has(page)) {
    pressedUntil.set(page, Date.now() + PRESS_MS)
    lastPress.set(page, Date.now())
  }
}

export function forgetPresses(page: number): void {
  pressedUntil.delete(page)
  lastPress.delete(page)
  journeys.delete(page)
}

function takePress(page: number): boolean {
  const pressed = Date.now() < (pressedUntil.get(page) ?? 0)
  if (pressed) {
    pressedUntil.set(page, 0)
  }
  return pressed
}

/** Whether the person began what this request does. Its redirects keep the answer. */
export function begunByPerson(page: number, request: number): boolean {
  const known = journeys.get(page)
  if (known?.request === request) {
    return known.pressed
  }
  const pressed = takePress(page)
  journeys.set(page, { request, pressed })
  return pressed
}

/** `address` as `tradePage` gives it. The same one twice in a moment opens once. */
export async function openTradeOutside(address: string): Promise<void> {
  const now = Date.now()
  if (last.address === address && now - last.at < SAME_AGAIN_MS) {
    return
  }
  last = { address, at: now }
  try {
    await openInBrowser(sellerLink(address))
  } catch (error) {
    last = { address: '', at: 0 }
    throw error
  }
}

/** A page was going to the trade site and was stopped. */
export function leaveForTrade(page: number, address: string, pressed = takePress(page)): void {
  if (!pressed) {
    tellWindow({ kind: 'wants-page', page, url: address })
    return
  }
  tellWindow({ kind: 'trade-outside', page })
  openTradeOutside(address).catch(() => console.warn('[poe2] the browser did not open'))
}
