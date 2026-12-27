import { useLayoutEffect, useRef, type RefObject } from 'react'
import { create } from 'zustand'
import { moveOnce, playMoment } from '../motion/motion'

/** How many builds the person brought since the app opened. One read from disk is not counted. */
export const useBrought = create<{ times: number }>(() => ({ times: 0 }))

export const tellBrought = (): void => useBrought.setState(({ times }) => ({ times: times + 1 }))

/** In the order they are read; the pieces come after, one behind the other. */
const PARTS = ':is(.character-top > *, .pl-top, .pl-path, .screen-title, .resistances, .pl-numbers)'
const PART_APART_MS = 45
const PIECE_APART_MS = 28

/** The build just brought shows up part by part, once. The page is whole from the start: only what
 *  is seen comes late, and never by a second. Tells how many were brought. */
export function useBroughtBuild(screen: RefObject<HTMLElement | null>, isCovered: boolean): number {
  const times = useBrought((state) => state.times)
  const seen = useRef(times)
  useLayoutEffect(() => {
    const page = screen.current
    if (isCovered || seen.current === times) {
      return
    }
    seen.current = times
    playMoment('brought', () => [
      moveOnce(
        page?.querySelector('.class-art'),
        [{ opacity: 0, transform: 'translateX(28px)' }, {}],
        {
          duration: 700
        }
      ),
      ...[...(page?.querySelectorAll(PARTS) ?? [])].map((part, at) =>
        moveOnce(part, [{ opacity: 0, transform: 'translateY(10px)' }, {}], {
          duration: 320,
          delay: Math.min(at, 6) * PART_APART_MS
        })
      ),
      ...[...(page?.querySelectorAll('.gear-board [data-place]') ?? [])].map((place, at) =>
        moveOnce(place, [{ opacity: 0, transform: 'scale(0.9)' }, {}], {
          duration: 300,
          delay: 160 + at * PIECE_APART_MS
        })
      )
    ])
  }, [screen, times, isCovered])
  return times
}
