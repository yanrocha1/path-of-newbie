import { useLayoutEffect, useRef, type RefObject } from 'react'
import { moveOnce, playMoment } from '../motion/motion'

/** Of the whole plan, however many steps it has. */
const ALL_MS = 260

/** A step taken fills its piece of the bar and the next one comes from ahead; undone, both go back.
 *  With the last one the whole bar lights, piece by piece. */
export function useStepTaken(card: RefObject<HTMLElement | null>, taken: number): void {
  const last = useRef(taken)
  useLayoutEffect(() => {
    const before = last.current
    last.current = taken
    const root = card.current
    if (!root || before === taken) {
      return
    }
    const isAhead = taken > before
    const bar = [...root.querySelectorAll('.plan-progress > li')]
    const lit = !isAhead
      ? bar.slice(taken, taken + 1)
      : taken === bar.length
        ? bar
        : [bar[taken - 1]]
    playMoment('step', () => [
      ...lit.map((piece, at) =>
        moveOnce(
          piece,
          [
            { opacity: 1, transform: isAhead ? 'scaleX(0)' : 'scaleX(1)' },
            { opacity: 1, transform: isAhead ? 'scaleX(1)' : 'scaleX(0)', offset: 0.6 },
            { opacity: 0, transform: isAhead ? 'scaleX(1)' : 'scaleX(0)' }
          ],
          {
            duration: 620,
            delay: (at * ALL_MS) / lit.length,
            easing: 'ease-out',
            pseudoElement: '::after'
          }
        )
      ),
      ...[
        ...root.querySelectorAll(
          ':scope > :is(header > b, .swap-sides, .swap-numbers, .plan-so-far)'
        )
      ].map((part) =>
        moveOnce(part, [{ opacity: 0.1, transform: `translateX(${isAhead ? 12 : -12}px)` }, {}], {
          duration: 280
        })
      )
    ])
  }, [card, taken])
}
