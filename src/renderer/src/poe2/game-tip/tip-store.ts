import { create } from 'zustand'
import type { TipSubject } from './tip-view'

type Box = { left: number; top: number; right: number; bottom: number }

type OpenTip = {
  /** Who opened it: a hint closes with the piece it is about. */
  readonly owner: string
  readonly subject: TipSubject
  /** Where the piece is now; null once it left the page. */
  readonly boxOf: () => Box | null
  /** What is to the left of here stays in sight, when there is room above or below the piece. */
  readonly leftEdge?: () => number | null
  /** Held by a click: it stays, scrolls and can be read with the keyboard. */
  readonly pinned: boolean
  /** By the keyboard, which moves into it. */
  readonly byKeyboard: boolean
  readonly at: number
}

export const useTip = create<{ tip: OpenTip | null }>(() => ({ tip: null }))

/** Enough to cross from one piece to the next, so the hint changes instead of blinking. */
const CROSSING_MS = 70
let leaving: ReturnType<typeof setTimeout> | undefined

export type TipAnchor = Pick<OpenTip, 'owner' | 'subject' | 'boxOf' | 'leftEdge'>

/** At once. A held hint does not give way to the mouse passing over something else. */
export function showTip(anchor: TipAnchor): void {
  const { tip } = useTip.getState()
  if (tip?.pinned) {
    return
  }
  clearTimeout(leaving)
  useTip.setState({
    tip: { ...anchor, pinned: false, byKeyboard: false, at: performance.now() }
  })
}

export function pinTip(anchor: TipAnchor, byKeyboard = false): void {
  clearTimeout(leaving)
  useTip.setState({ tip: { ...anchor, pinned: true, byKeyboard, at: performance.now() } })
}

export function closeTip(): void {
  clearTimeout(leaving)
  if (useTip.getState().tip) {
    useTip.setState({ tip: null })
  }
}

/** The mouse or the keyboard left the piece. */
export function leaveTip(owner: string): void {
  clearTimeout(leaving)
  leaving = setTimeout(() => {
    const { tip } = useTip.getState()
    if (tip?.owner === owner && !tip.pinned) {
      closeTip()
    }
  }, CROSSING_MS)
}

/** The piece itself is gone. */
export function dropTip(owner: string): void {
  if (useTip.getState().tip?.owner === owner) {
    closeTip()
  }
}
