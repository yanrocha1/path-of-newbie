import { useId, useRef } from 'react'
import { Icon, type IconName } from '../shell/Icon'
import { IconButton } from './Button'
import './common.css'
import './press.css'

export type MoreItem = {
  symbol: IconName
  name: string
  /** What the keyboard does the same with, as in "Ctrl+F". */
  keys?: string
  /** For a proof page to find it, whatever the language. */
  id?: string
  onPress: () => void
}

/** What is rarely used, behind three dots: the screen keeps only what is used all the time. The
 *  browser opens it over everything, beside its button, and closes it with Esc or a press outside. */
export function MoreMenu(props: {
  /** Of what these are more: read aloud and shown under the mouse. */
  name: string
  items: readonly MoreItem[]
  /** Something in it waits for the person. */
  news?: 'answering' | 'news' | null
  className?: string
}): React.JSX.Element | null {
  const { name, items, news, className } = props
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  if (items.length === 0) {
    return null
  }
  const rows = (): HTMLElement[] => [...(box.current?.querySelectorAll('button') ?? [])]
  return (
    <>
      <IconButton
        symbol="dots"
        name={name}
        className={className}
        popoverTarget={id}
        aria-haspopup="menu"
        data-news={news ?? undefined}
        data-more=""
      />
      <div
        ref={box}
        id={id}
        className="po-more"
        popover="auto"
        role="menu"
        aria-label={name}
        onToggle={({ newState }) => {
          if (newState === 'open') {
            rows()[0]?.focus()
          }
        }}
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
          if (step) {
            event.preventDefault()
            const all = rows()
            const at = all.indexOf(document.activeElement as HTMLElement)
            all.at((at + step) % all.length)?.focus()
          }
        }}
      >
        {items.map(({ symbol, name: item, keys, id: which, onPress }) => (
          <button
            key={item}
            type="button"
            role="menuitem"
            data-item={which}
            onClick={() => {
              // Closed first, or it would give the keyboard back over what opens now.
              box.current?.hidePopover?.()
              onPress()
            }}
          >
            <Icon name={symbol} inherit size={18} />
            <span>{item}</span>
            {keys ? <kbd>{keys}</kbd> : null}
          </button>
        ))}
      </div>
    </>
  )
}
