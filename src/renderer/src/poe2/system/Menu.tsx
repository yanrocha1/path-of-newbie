import { useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Icon, type IconName } from '../shell/Icon'
import { IconButton } from './Button'
import './common.css'
import './menu.css'

/** Three dots with what a screen does and does not need in sight. `children` gets the way to close it. */
export function Menu(props: {
  name: string
  children: (close: () => void) => React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <IconButton symbol="dots" name={props.name} raised chosen={undefined} />
      </PopoverTrigger>
      {/* Out of the screens, so it takes the app's look by itself. */}
      <PopoverContent
        align="end"
        data-activity-portal-container=""
        className="po-menu scrollbar-sleek w-auto overflow-auto p-0"
      >
        {props.children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  )
}

export function MenuRow(props: {
  symbol?: IconName
  title: string
  text?: string
  onPress: () => void
}): React.JSX.Element {
  const { symbol, title, text, onPress } = props
  return (
    <button type="button" className="po-menu-row" onClick={onPress}>
      {symbol ? <Icon name={symbol} inherit /> : null}
      <span>
        <b>{title}</b>
        {text ? <small>{text}</small> : null}
      </span>
    </button>
  )
}
