import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { newestFirst } from './newest-first'

export type Happened = {
  readonly key: string
  readonly title: string
  /** What matters of it, beside its name. */
  readonly answer: string | null
  readonly whole: React.ReactNode
}

/** Where not everything fits: what just happened, one open at a time and the newest on top. The others
 *  are a line that opens in its place. */
export function PlayingHappened({ all }: { all: readonly Happened[] }): React.JSX.Element | null {
  const [picked, setPicked] = useState<{ key: string; over: string } | null>(null)
  const opened = useRef<HTMLLIElement>(null)
  const isPressed = useRef(false)
  const order = newestFirst(all.map(({ key }) => key))
  const [newest] = order
  // Something newer takes the turn back.
  const open = picked && picked.over === newest && order.includes(picked.key) ? picked.key : newest
  useLayoutEffect(() => {
    if (isPressed.current) {
      isPressed.current = false
      opened.current?.focus({ preventScroll: true })
    }
  }, [open])
  if (newest === undefined) {
    return null
  }
  return (
    <ol className="pl-happened">
      {order.map((key) => {
        const one = all.find((each) => each.key === key)!
        return key === open ? (
          <li key={key} ref={opened} tabIndex={-1}>
            {one.whole}
          </li>
        ) : (
          <li key={key}>
            <button
              type="button"
              className="pl-happened-line"
              aria-expanded={false}
              onClick={() => {
                isPressed.current = true
                setPicked({ key, over: newest })
              }}
            >
              <b>{one.title}</b>
              {one.answer ? <span>{one.answer}</span> : null}
              <ChevronDown size={16} aria-hidden />
            </button>
          </li>
        )
      })}
    </ol>
  )
}
