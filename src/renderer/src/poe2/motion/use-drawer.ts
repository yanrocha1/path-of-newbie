import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { moveOnce } from './motion'

const TIMING = { duration: 280, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' }

/** What comes after the element on the screen: its own siblings and those of what it is in. */
function allAfter(element: Element, end: Element | null): readonly Element[] {
  const found: Element[] = []
  for (let at: Element | null = element; at && at !== end; at = at.parentElement) {
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) {
      found.push(next)
    }
  }
  return found
}

/** A part that opens under a band. The layout changes once and the pieces slide over it: the box and
 *  its content move against each other, so the content stays put while the edge uncovers it, and what
 *  is under goes along with that edge. `frame`'s `::before` draws the box's own lines. */
export function useDrawer(
  isOpen: boolean,
  end: string
): {
  frame: RefObject<HTMLElement | null>
  drawer: RefObject<HTMLDivElement | null>
  /** Still there while it closes. */
  isShown: boolean
} {
  const [isKept, setKept] = useState(isOpen)
  const frame = useRef<HTMLElement>(null)
  const drawer = useRef<HTMLDivElement>(null)
  const last = useRef<{ isOpen: boolean; from: number; moves: readonly Animation[] }>({
    isOpen,
    from: 0,
    moves: []
  })
  useLayoutEffect(() => {
    const { isOpen: wasOpen, from: began, moves: old } = last.current
    if (wasOpen === isOpen) {
      return
    }
    // Pressed again on the way: it turns back from where it is.
    const progress = old[0]?.effect?.getComputedTiming().progress
    const start = wasOpen ? 1 : 0
    const from = typeof progress === 'number' ? began + (start - began) * progress : start
    old.forEach((move) => move.cancel())

    const box = drawer.current
    const height = box?.offsetHeight ?? 0
    const slide = (element: Element | null | undefined, way: 1 | -1, pseudoElement?: string) =>
      moveOnce(
        element,
        [from, isOpen ? 1 : 0].map((part) => ({
          transform: `translateY(${way * (1 - part) * height}px)`
        })),
        { ...TIMING, ...(pseudoElement ? { pseudoElement } : {}) }
      )
    const moves = [
      slide(box, -1),
      slide(box?.firstElementChild, 1),
      slide(frame.current, -1, '::before'),
      ...(frame.current
        ? allAfter(frame.current, frame.current.closest(end)).map((element) => slide(element, -1))
        : [])
    ].filter((move) => move !== null)
    last.current = { isOpen, from, moves }
    if (isOpen || moves.length === 0) {
      setKept(isOpen)
      return
    }
    moves[0]?.finished.then(
      () => setKept(false),
      () => undefined
    )
  }, [isOpen, end])
  return { frame, drawer, isShown: isOpen || isKept }
}
