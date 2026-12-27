import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTipPiece } from '../game-tip/use-tip-anchor'

const CUT_PX = 1

/** The words under a name in the list. Where they are cut, a click or the keyboard shows all of them. */
export function WholeWords(props: {
  /** All of them, with what only the hint says. */
  words: readonly string[]
  /** The hint has more than the page. */
  hasMore: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const { words, hasMore } = props
  const box = useRef<HTMLDivElement>(null)
  const [isCut, setCut] = useState(false)
  const whole = words.join('\n')
  useLayoutEffect(() => {
    const element = box.current
    if (!element) {
      return undefined
    }
    const look = (): void =>
      setCut(
        [element, ...element.querySelectorAll('*')].some(
          (one) => one.clientHeight > 0 && one.scrollHeight > one.clientHeight + CUT_PX
        )
      )
    look()
    const resized = new ResizeObserver(look)
    resized.observe(element)
    return () => resized.disconnect()
  }, [whole])
  const subject = useMemo(() => {
    const [title = '', ...lines] = whole.split('\n')
    return isCut || hasMore ? { kind: 'words' as const, title, lines } : null
  }, [whole, isCut, hasMore])
  return (
    <div ref={box} className="ll-said" {...useTipPiece(subject)}>
      {props.children}
    </div>
  )
}
