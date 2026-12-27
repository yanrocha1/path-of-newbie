import { useLayoutEffect, useRef, type RefObject } from 'react'
import { moveOnce, playMoment } from '../motion/motion'

/** From one step to the next: the page comes from where the person is going, and on the way along
 *  the foot the ember walks to its new place. */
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
    const nodes = [...root.querySelectorAll<HTMLElement>('.trail > li')]
    const [from, to] = [nodes[before], nodes[position]]
    playMoment('step', () => [
      moveOnce(root.querySelector(':scope > .setup-art'), [{ opacity: 0 }, {}], {
        duration: 620,
        easing: 'ease-out'
      }),
      moveOnce(
        root.querySelector(':scope > main'),
        [{ opacity: 0, transform: `translateX(${way * 26}px)` }, {}],
        { duration: 340 }
      ),
      moveOnce(
        to?.querySelector('.node > *'),
        [{ transform: `translateX(${(from?.offsetLeft ?? 0) - (to?.offsetLeft ?? 0)}px)` }, {}],
        { duration: 480 }
      ),
      ...(way > 0 ? nodes.slice(before + 1, position + 1) : []).map((node) =>
        moveOnce(node, [{ transform: 'scaleX(0)' }, {}], {
          duration: 480,
          pseudoElement: '::before'
        })
      )
    ])
  }, [screen, position])
}
