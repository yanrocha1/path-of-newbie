import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** How many losses are under the end of a list that scrolls, or left out of it, so that whoever does not scroll is told.
 *  Counted again when the list, what it says or its place changes. */
export function useLossesBelow(result: unknown): {
  readonly list: React.RefObject<HTMLDivElement | null>
  readonly below: number
  /** None of them is seen. */
  readonly isAll: boolean
  readonly count: () => void
} {
  const list = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(0)
  const [isAll, setIsAll] = useState(false)
  const count = useCallback(() => {
    const box = list.current
    const isMore = box !== null && box.scrollHeight - box.clientHeight - box.scrollTop > 1
    // Where the end fades out, the words are there and are not read.
    const fades = isMore ? Number.parseFloat(getComputedStyle(box).scrollPaddingBottom) || 0 : 0
    const end = (box?.getBoundingClientRect().bottom ?? 0) + 1 - fades
    // The words, for the space under them may go and they are still read.
    const words = list.current?.querySelectorAll('li[data-change="loss"] > :last-child') ?? []
    const unseen = [...words].filter(
      (one) => one.getClientRects().length === 0 || one.getBoundingClientRect().bottom > end
    )
    setBelow(unseen.length)
    setIsAll(unseen.length > 0 && unseen.length === words.length)
  }, [])
  useLayoutEffect(() => {
    count()
    const observer = new ResizeObserver(count)
    for (const one of [list.current, ...(list.current?.children ?? [])]) {
      if (one) {
        observer.observe(one)
      }
    }
    return () => observer.disconnect()
  }, [count, result])
  return { list, below, isAll, count }
}
