import { useLayoutEffect, type RefObject } from 'react'
import { moveOnce, type Frames } from './motion'

/** How what was asked for comes in: from just above, where it was pressed. */
const OPENS: Frames = [
  { opacity: 0, transform: 'translateY(-6px)' },
  { opacity: 1, transform: 'none' }
]
/** How a place shows another thing. */
export const ANOTHER: Frames = [
  { opacity: 0.2, transform: 'translateY(6px)' },
  { opacity: 1, transform: 'none' }
]
export const SHORT = { duration: 200 }

/** For a part that is only on the page after a press. */
export function useOpens(element: RefObject<Element | null>, wasPressed = true): void {
  useLayoutEffect(() => {
    if (wasPressed) {
      moveOnce(element.current, OPENS, SHORT)
    }
  }, [element, wasPressed])
}
