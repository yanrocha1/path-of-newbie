import { useLayoutEffect, type RefObject } from 'react'

/** Says on the top whether the names of the screens begin before the conversation ends. */
export function useOverChat(top: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const bar = top.current
    const chat = bar?.parentElement?.querySelector('.left-side')
    const band = bar?.querySelector('.tab-band')
    if (!bar || !chat || !band) {
      return
    }
    const measure = (): void => {
      const end = chat.getBoundingClientRect()
      const names = band.getBoundingClientRect()
      bar.toggleAttribute('data-over-chat', end.width > 0 && names.left < end.right)
    }
    measure()
    const observer = new ResizeObserver(measure)
    for (const one of [bar, chat, band]) {
      observer.observe(one)
    }
    return () => observer.disconnect()
  }, [top])
}
