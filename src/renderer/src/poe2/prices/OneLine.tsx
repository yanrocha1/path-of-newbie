import { useLayoutEffect, useRef, useState } from 'react'

/** Always in one line: where the whole words do not fit, the short ones. Give it `full` as its key,
 *  since only the whole words are measured. */
export function OneLine({
  full,
  short,
  children,
  ...rest
}: {
  full: string
  short: string
  children?: React.ReactNode
} & React.HTMLAttributes<HTMLSpanElement>): React.JSX.Element {
  const line = useRef<HTMLSpanElement>(null)
  const words = useRef<HTMLSpanElement>(null)
  const needs = useRef(0)
  const [isShort, setShort] = useState(false)
  useLayoutEffect(() => {
    const [box, inside] = [line.current, words.current]
    if (!box || !inside) {
      return
    }
    const fit = (): void => {
      if (inside.textContent?.startsWith(full)) {
        needs.current = inside.offsetWidth
      }
      setShort(needs.current > box.clientWidth)
    }
    fit()
    // The letters measured first may not be the ones of the app yet.
    void document.fonts?.ready.then(fit)
    const watch = new ResizeObserver(fit)
    watch.observe(box)
    return () => watch.disconnect()
    // Whole again in bigger letters, the words may not fit: measured once more.
  }, [full, isShort])
  return (
    <span ref={line} {...rest}>
      <span ref={words}>
        {isShort ? short : full}
        {children}
      </span>
    </span>
  )
}
