import { useLayoutEffect, useState } from 'react'
import type { Part, Size } from '../tree/tree-camera'

/** What of the map nothing covers, and the words over it. Null where nothing lies over the map. */
export type Free = { readonly free: Part; readonly words: Part | null } | null

function partOf(whole: DOMRect, element: Element | null | undefined): Part | null {
  const box = element?.getBoundingClientRect()
  return box && box.width > 0 && box.height > 0
    ? {
        left: Math.round(box.left - whole.left),
        top: Math.round(box.top - whole.top),
        right: Math.round(box.right - whole.left),
        bottom: Math.round(box.bottom - whole.top)
      }
    : null
}

export function useFree(canvas: React.RefObject<HTMLElement | null>, size: Size | null): Free {
  const [free, setFree] = useState<Free>(null)
  useLayoutEffect(() => {
    const room = canvas.current?.closest('.mr-room')
    const parts = ['.mr-free', '.mr-words'].flatMap((one) => room?.querySelector(one) ?? [])
    if (!canvas.current || parts.length === 0) {
      return
    }
    const measure = (): void => {
      const whole = canvas.current?.getBoundingClientRect()
      const seen = whole ? partOf(whole, parts[0]) : null
      const now = whole && seen ? { free: seen, words: partOf(whole, parts[1]) } : null
      setFree((before) => (JSON.stringify(before) === JSON.stringify(now) ? before : now))
    }
    measure()
    const watch = new ResizeObserver(measure)
    parts.forEach((part) => watch.observe(part))
    return () => watch.disconnect()
  }, [canvas, size])
  return free
}
