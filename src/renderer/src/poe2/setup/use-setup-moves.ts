import { useLayoutEffect, useRef, type RefObject } from 'react'
import { moveOnce, playMoment } from '../motion/motion'

/** From one step to the next, the page comes from where the person is going. */
export function useSetupMoves(screen: RefObject<HTMLElement | null>, position: number): void {
  const last = useRef(position)
  useLayoutEffect(() => {
    const before = last.current
    last.current = position
    const root = screen.current
    if (!root || before === position) {
      return
    }
    const way = position > before ? 1 : -1
    playMoment('step', () => [
      moveOnce(root.querySelector(':scope > .setup-art > .po-drawing'), [{ opacity: 0 }, {}], {
        duration: 620,
        easing: 'ease-out'
      }),
      moveOnce(
        root.querySelector(':scope > main'),
        [{ opacity: 0, transform: `translateX(${way * 26}px)` }, {}],
        { duration: 340 }
      )
    ])
  }, [screen, position])
}
