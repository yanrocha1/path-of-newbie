import { useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'

export type MenuEntry = { readonly label: string; readonly run: () => void }

/** What is rarely done, all behind three dots. */
export function MapMenu(props: { entries: readonly MenuEntry[] }): React.JSX.Element | null {
  const { t } = useText()
  const [isOpen, setOpen] = useState(false)
  if (props.entries.length === 0) {
    return null
  }
  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="po-icon-button"
          data-raised
          aria-haspopup="menu"
          aria-label={t('atlasMore')}
          title={t('atlasMore')}
        >
          <Icon name="dots" inherit size={22} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        role="menu"
        aria-label={t('atlasMore')}
        data-activity-portal-container=""
        className="scrollbar-sleek max-h-96 w-72 overflow-auto p-2"
        onKeyDown={(event) => {
          const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=menuitem]')]
          const at = items.indexOf(document.activeElement as HTMLElement)
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
          if (step) {
            event.preventDefault()
            items.at((at + step) % items.length)?.focus()
          }
        }}
      >
        {props.entries.map(({ label, run }) => (
          <button
            key={label}
            type="button"
            role="menuitem"
            className="poe2-menu-row"
            onClick={() => {
              setOpen(false)
              run()
            }}
          >
            {label}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}
