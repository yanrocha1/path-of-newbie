import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { isWideMoment, moveOnce, watchMotion, type Frames } from './motion'
import { watchSymbols } from './symbol-turns'

/** For the window of the app: its animations follow the person's choice and the window's use. */
export function useMotion(): void {
  const isWanted = usePoe2Preferences((state) => state.motion)
  useLayoutEffect(() => watchMotion(isWanted), [isWanted])
}

const calm = (): MediaQueryList => matchMedia('(prefers-reduced-motion: reduce)')

/** The system asks for less motion, and it wins over the choice in the app. */
export function useSystemCalm(): boolean {
  return useSyncExternalStore(
    (tell) => {
      const query = calm()
      query.addEventListener('change', tell)
      return () => query.removeEventListener('change', tell)
    },
    () => calm().matches
  )
}

/** For the element that holds the open screen; the windows beside the game do not ask for it.
 *  Another `shown` is another screen to go round, and a covered one has nobody looking. */
export function useLivingSymbols(
  screen: RefObject<HTMLElement | null>,
  shown: string,
  isCovered: boolean
): void {
  useEffect(
    () => (screen.current && !isCovered ? watchSymbols(screen.current) : undefined),
    [screen, shown, isCovered]
  )
}

/** Moves the element when what it shows is another, and not when it first appears. */
export function useMoveOnChange(
  element: RefObject<Element | null>,
  shown: string | number | undefined,
  frames: Frames,
  options: Parameters<typeof moveOnce>[2]
): void {
  const latest = useRef({ frames, options })
  useEffect(() => {
    latest.current = { frames, options }
  })
  const before = useRef(shown)
  useLayoutEffect(() => {
    if (before.current !== shown) {
      before.current = shown
      if (!isWideMoment()) {
        moveOnce(element.current, latest.current.frames, latest.current.options)
      }
    }
  }, [element, shown])
}
