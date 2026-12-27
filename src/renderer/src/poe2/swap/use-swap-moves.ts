import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { SwapAnswer } from '../../../../shared/poe2/swap'
import { moveOnce, playMoment } from '../motion/motion'

type Status = SwapAnswer['status'] | undefined

/** Accepted, a line of ember runs along the top of the card; undone, it runs back. */
export function useSwapDecided(card: RefObject<HTMLElement | null>, status: Status): void {
  const last = useRef(status)
  useLayoutEffect(() => {
    const before = last.current
    last.current = status
    const isAccepted = status === 'accepted' && (before === 'ready' || before === 'undone')
    if (!isAccepted && !(status === 'undone' && before === 'accepted')) {
      return
    }
    const [empty, full] = ['scaleX(0)', 'scaleX(1)']
    playMoment('swap', () => [
      moveOnce(
        card.current,
        [
          { opacity: 1, transform: isAccepted ? empty : full },
          { opacity: 1, transform: isAccepted ? full : empty, offset: 0.6 },
          { opacity: 0, transform: isAccepted ? full : empty }
        ],
        { duration: 720, easing: 'ease-out', pseudoElement: '::before' }
      ),
      moveOnce(
        card.current?.querySelector(`.swap-side[data-side="${isAccepted ? 'in' : 'out'}"]`),
        [
          { transform: 'none' },
          { transform: `translateX(${isAccepted ? 5 : -5}px)`, offset: 0.35 },
          { transform: 'none' }
        ],
        { duration: 420, easing: 'ease-in-out' }
      ),
      moveOnce(
        card.current?.querySelector(':scope > [role="status"]'),
        [{ opacity: 0, transform: 'translateX(-6px)' }, {}],
        { duration: 300, delay: 120 }
      )
    ])
  }, [card, status])
}
