import { useLayoutEffect, useRef } from 'react'

/** How much of the answer is left out, from nothing to all but the verdict: see
 *  styles/poe2-copied-corner.css. */
const STEPS = ['all', 'short', 'verdict', 'least'] as const
const APART = 8
const LEAST_WIDE = 250

/** On the Build the item stands beside the name, over the painting: what would reach the numbers
 *  under it is left out, and is one press away in the conversation. */
export function useRoomInHead(card: unknown): React.RefObject<HTMLDivElement | null> {
  const corner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const own = corner.current
    const main = own?.parentElement
    if (!own || !main) {
      return
    }
    const fit = (): void => {
      const head = main.querySelector('.bd-head')?.getBoundingClientRect()
      const numbers = main.querySelector('.bd-numbers')?.getBoundingClientRect()
      own.style.maxWidth = ''
      own.dataset.room = 'all'
      if (!head || !numbers) {
        return
      }
      const ways = [...main.querySelectorAll('.bd-head nav > *')]
      const end = Math.max(0, ...ways.map((one) => one.getBoundingClientRect().right))
      const wide = own.getBoundingClientRect().right - end - APART * 2
      own.style.maxWidth = `${Math.max(LEAST_WIDE, wide)}px`
      for (const step of STEPS) {
        own.dataset.room = step
        if (own.getBoundingClientRect().height <= numbers.top - head.top - APART) {
          break
        }
      }
    }
    const sizes = new ResizeObserver(fit)
    const watch = (): void => {
      sizes.disconnect()
      for (const one of [main, own.firstElementChild, main.querySelector('.bd-head')]) {
        if (one) {
          sizes.observe(one)
        }
      }
      fit()
    }
    // Another tab is another child of it.
    const tabs = new MutationObserver(watch)
    tabs.observe(main, { childList: true })
    watch()
    return () => {
      sizes.disconnect()
      tabs.disconnect()
    }
  }, [card])
  return corner
}
