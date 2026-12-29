import { useLayoutEffect, useRef } from 'react'

/** What may be left out, what matters most first: see styles/poe2-copied-corner.css. The verdict and
 *  the price are never in it. */
const PARTS = [
  ['wear', '.copied-brief > footer > :not(p, .copied-search)'],
  ['worse', '.copied-brief > footer > p'],
  ['text', '.copied-answer > p'],
  ['settle', '.copied-settle'],
  ['last', '.copied-last'],
  ['told', '.copied-told'],
  ['coins', '.value-coins:not(:empty)'],
  ['search', '.copied-search']
] as const
/** Until these are in, the drawing of the item is small and its base is not said. */
const MATTER: readonly string[] = ['wear', 'worse', 'text']
const APART = 8
const BESIDE_NAME = 16
const LEAST_WIDE = 220

/** Where the words end, which a title as wide as the screen does not tell. */
function endOfWords(of: Element | null): number {
  if (!of) {
    return 0
  }
  const words = document.createRange()
  words.selectNodeContents(of)
  return Math.max(0, ...[...words.getClientRects()].map(({ right }) => right))
}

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
      const head = main.querySelector('.bd-head')
      const numbers = main.querySelector('.bd-numbers')
      own.style.maxWidth = ''
      delete own.dataset.out
      delete own.dataset.tight
      if (!head || !numbers) {
        return
      }
      const end = Math.max(
        endOfWords(head.querySelector('h1')),
        endOfWords(head.querySelector('nav'))
      )
      const wide = own.getBoundingClientRect().right - end - BESIDE_NAME
      own.style.maxWidth = `${Math.max(LEAST_WIDE, wide)}px`
      const room = numbers.getBoundingClientRect().top - head.getBoundingClientRect().top - APART
      const isPriceCut = (): boolean =>
        [...own.querySelectorAll('.value-line')].some(
          (one) => one.scrollWidth > one.clientWidth + 1
        )
      const fits = (): boolean => own.getBoundingClientRect().height <= room && !isPriceCut()
      if (fits()) {
        return
      }
      const isThere = (part: string): boolean =>
        PARTS.some(([name, where]) => name === part && own.querySelector(where) !== null)
      /** Fills what room there is, and answers how much of what matters stayed out. */
      const fill = (): number => {
        let out: readonly string[] = PARTS.map(([name]) => name)
        for (const part of ['', ...out.filter(isThere)]) {
          const without = out
          out = out.filter((one) => one !== part)
          own.dataset.out = out.join(' ')
          if (part && !fits()) {
            out = without
            own.dataset.out = out.join(' ')
          }
        }
        return out.filter((part) => MATTER.includes(part) && isThere(part)).length
      }
      const missing = fill()
      if (missing > 0 || !fits()) {
        const isOver = !fits()
        own.dataset.tight = ''
        if (fill() >= missing && !isOver) {
          delete own.dataset.tight
          fill()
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
    // What comes later, as the price does, may come into a part that is out and changes no size.
    const words = new MutationObserver(fit)
    words.observe(own, { childList: true, subtree: true, characterData: true })
    watch()
    return () => {
      words.disconnect()
      sizes.disconnect()
      tabs.disconnect()
    }
  }, [card])
  return corner
}
