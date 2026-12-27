import { useState } from 'react'
import { MessageSquareQuote, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useText } from '../../i18n/use-text'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { openSettings } from '../../settings/settings-place'

/** The phrases the person always uses, one click from being sent. Without any, there is no button. */
export function MyAsks(props: {
  onAsk: (text: string) => void
  disabled?: boolean
}): React.JSX.Element | null {
  const { t } = useText()
  const [open, setOpen] = useState(false)
  const asks = usePoe2Preferences((state) => state.asks)
  if (asks.length === 0) {
    return null
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="compose-asks"
          aria-label={t('asksTitle')}
          title={t('asksTitle')}
          disabled={props.disabled}
        >
          <MessageSquareQuote className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="my-asks w-88 p-1">
        <ul>
          {asks.map((ask) => (
            <li key={ask}>
              <button
                type="button"
                className="poe2-menu-row"
                title={ask}
                onClick={() => {
                  setOpen(false)
                  props.onAsk(ask)
                }}
              >
                <span>{ask}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="poe2-menu-row is-action"
          onClick={() => {
            setOpen(false)
            openSettings('notebook')
          }}
        >
          <Pencil className="size-4" />
          <span>{t('asksChange')}</span>
        </button>
      </PopoverContent>
    </Popover>
  )
}
