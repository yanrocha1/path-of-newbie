import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import { moveOnce, playMoment } from './motion'

/** A two-handed weapon also empties the other hand. More than that is another set of pieces. */
const MOST_CHANGED = 2

/** The piece that came into a place settles there, over a warm light. Each place says which it is in
 *  `data-place`; `worn` is null for an empty one. */
export function useNewPiece(
  board: RefObject<HTMLElement | null>,
  worn: ReadonlyMap<ItemSlot, string | null>
): void {
  const last = useRef(worn)
  useLayoutEffect(() => {
    const before = last.current
    last.current = worn
    const changed = [...worn].filter(([slot, name]) => (before.get(slot) ?? null) !== name)
    const came = changed.flatMap(([slot, name]) => {
      const place = name && board.current?.querySelector(`[data-place="${slot}"]`)
      return place ? [place] : []
    })
    if (changed.length > MOST_CHANGED || came.length === 0) {
      return
    }
    playMoment('piece', () =>
      came.flatMap((place) => [
        moveOnce(
          place.querySelector('img, .silhouette'),
          [
            { opacity: 0, transform: 'translateY(-9%) scale(1.14)' },
            { opacity: 1, transform: 'none' }
          ],
          { duration: 380 }
        ),
        moveOnce(
          place,
          [
            { opacity: 0, transform: 'scale(0.6)' },
            { opacity: 1, transform: 'scale(1)', offset: 0.3 },
            { opacity: 0, transform: 'scale(1.08)' }
          ],
          { duration: 820, easing: 'ease-out', pseudoElement: '::after' }
        )
      ])
    )
  }, [board, worn])
}
