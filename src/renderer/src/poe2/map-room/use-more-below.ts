import { useLayoutEffect, useRef } from 'react'

/** Says in `data-more`, on what scrolls, that there is more under what is seen. `of` names what is in
 *  it, for a box that changes all it holds. */
export function useMoreBelow(of?: string): React.RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const list = box.current
    if (!list) {
      return
    }
    const look = (): void => {
      const left = list.scrollHeight - list.clientHeight - list.scrollTop
      list.toggleAttribute('data-more', left > 1)
    }
    look()
    list.addEventListener('scroll', look, { passive: true })
    const observer = new ResizeObserver(look)
    observer.observe(list)
    for (const one of list.children) {
      observer.observe(one)
    }
    return () => {
      list.removeEventListener('scroll', look)
      observer.disconnect()
    }
  }, [of])
  return box
}
