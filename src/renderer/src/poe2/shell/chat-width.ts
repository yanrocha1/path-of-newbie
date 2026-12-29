import { useSyncExternalStore } from 'react'

export const CHAT_MIN_WIDTH = 300
export const PANEL_MIN_WIDTH = 420
export const CHAT_LIST_WIDTH = 236
/** Below both minimums side by side, the window shows one at a time. */
export const TWO_SIDES_MIN_WIDTH = 760
/** The bar of the bots at its widest, beside the conversation. */
const BAR_WIDTH = 40
/** From here on, the tree on the right keeps its room with the history beside the conversation. */
export const LIST_BESIDE_MIN_WIDTH = 1800

const DEFAULT_SHARE = 0.208
const DEFAULT_MIN = 300
const DEFAULT_MAX = 400

export type ChatWidths = { width: number; min: number; max: number; usual: number }

/** The history is closed until asked for; over the conversation when beside it the tree would shrink. */
export function chatListPlace(
  saved: boolean | null,
  windowWidth: number,
  panelHidden = false
): 'beside' | 'closed' | 'over' {
  const least = panelHidden ? CHAT_LIST_WIDTH + TWO_SIDES_MIN_WIDTH : LIST_BESIDE_MIN_WIDTH
  if (windowWidth < least) {
    return 'over'
  }
  return saved === true ? 'beside' : 'closed'
}

/** The conversation's width in this window. What was saved stays saved when it does not fit now. */
export function chatWidths(
  saved: number | null,
  windowWidth: number,
  listWidth: number = 0
): ChatWidths {
  const min = CHAT_MIN_WIDTH
  const max = Math.max(min, windowWidth - PANEL_MIN_WIDTH - BAR_WIDTH - listWidth)
  const fit = (width: number): number => Math.min(max, Math.max(min, Math.round(width)))
  const usual = fit(Math.min(DEFAULT_MAX, Math.max(DEFAULT_MIN, windowWidth * DEFAULT_SHARE)))
  return { width: saved === null ? usual : fit(saved), min, max, usual }
}

function subscribeWidth(changed: () => void): () => void {
  window.addEventListener('resize', changed)
  return () => window.removeEventListener('resize', changed)
}

export function useWindowWidth(): number {
  return useSyncExternalStore(subscribeWidth, () => window.innerWidth)
}
