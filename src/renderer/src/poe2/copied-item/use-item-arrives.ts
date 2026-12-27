import { useLayoutEffect, useRef, type RefObject } from 'react'
import { moveOnce, playMoment } from '../motion/motion'
import type { CopiedSaid } from './copied-words'

type Tone = CopiedSaid['tone'] | null

/** The item comes in, and its verdict after it: one to use is lifted over an ember, one to keep is
 *  put down, and the others only appear. */
export function useItemArrives(
  root: RefObject<HTMLElement | null>,
  item: {
    id: string
    /** Null while the app is still looking. */
    tone: Tone
    /** The other place that shows the same item. */
    isAside?: boolean
  }
): void {
  const { id, tone, isAside = false } = item
  const last = useRef<{ id: string; tone: Tone } | null>(null)
  useLayoutEffect(() => {
    const before = last.current
    last.current = { id, tone }
    const box = root.current
    const isNew = before?.id !== id
    // Opening a screen where it already was is not an item arriving.
    if (
      !box?.checkVisibility({ visibilityProperty: true }) ||
      (!isNew && before?.tone === tone) ||
      (isAside && !before)
    ) {
      return
    }
    const drawing = box.querySelector('.copied-image, .pl-drawing')
    const word = box.querySelector('.copied-answer h3, .copied-said, .pl-verdict strong')
    playMoment(isAside ? 'item-aside' : 'item', () => [
      isNew
        ? moveOnce(
            box,
            [
              { opacity: 0, transform: 'translateY(-8px)' },
              { opacity: 1, transform: 'none' }
            ],
            {
              duration: 240
            }
          )
        : null,
      ...(tone
        ? [
            moveOnce(
              word,
              [
                { opacity: 0, transform: 'translateX(-8px)' },
                { opacity: 1, transform: 'none' }
              ],
              { duration: 300, delay: isNew ? 140 : 0 }
            ),
            tone === 'use' || tone === 'keep'
              ? moveOnce(
                  drawing?.firstElementChild,
                  [
                    { transform: 'none' },
                    {
                      transform:
                        tone === 'use' ? 'translateY(-12%) scale(1.12)' : 'translateY(10%)',
                      offset: 0.4
                    },
                    { transform: 'none' }
                  ],
                  { duration: 460, delay: isNew ? 140 : 0, easing: 'ease-in-out' }
                )
              : null,
            tone === 'use'
              ? moveOnce(
                  drawing,
                  [
                    { opacity: 0, transform: 'scale(0.6)' },
                    { opacity: 1, transform: 'scale(1)', offset: 0.35 },
                    { opacity: 0, transform: 'scale(1.15)' }
                  ],
                  {
                    duration: 700,
                    delay: isNew ? 140 : 0,
                    easing: 'ease-out',
                    pseudoElement: '::after'
                  }
                )
              : null
          ]
        : [])
    ])
  }, [root, id, tone, isAside])
}
