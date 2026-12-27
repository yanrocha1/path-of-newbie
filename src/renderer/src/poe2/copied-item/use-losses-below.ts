import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** How many losses are under the end of a list that scrolls, so that whoever does not scroll is told.
 *  Counted again when the list, what it says or its place changes. */
export function useLossesBelow(result: unknown): {
  readonly list: React.RefObject<HTMLDivElement | null>
  readonly below: number
  readonly count: () => void
} {
  const list = useRef<HTMLDivElement>(null)
  const [below, setBelow] = useState(0)
  const count = useCallback(() => {
    const end = (list.current?.getBoundingClientRect().bottom ?? 0) + 1
    // The words, for the space under them may go and they are still read.
    const words = list.current?.querySelectorAll('li[data-change="loss"] > :last-child') ?? []
    setBelow([...words].filter((one) => one.getBoundingClientRect().bottom > end).length)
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
  return { list, below, count }
}
