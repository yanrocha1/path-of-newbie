import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/** The tip marks the Esc as used, and the field or the window under it would lose the key. */
function leaveEscape(event: KeyboardEvent): void {
  if (!event.defaultPrevented) {
    // Only the next call, which is the one of the tip: whoever comes after can still use the key.
    event.preventDefault = () => void Reflect.deleteProperty(event, 'preventDefault')
  }
}

/** The name of a symbol, on cream. What a gem, an item or a point does is said by `game-tip`. */
export function NameTip(props: {
  name: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  /** Only for the catalogue: always in sight. */
  open?: boolean
  children: React.ReactElement
}): React.JSX.Element {
  const { name, side = 'bottom', open, children } = props
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open}>
        {/* The button already has this name: described by it too, it would be read twice. */}
        <TooltipTrigger asChild aria-describedby={undefined}>
          {children}
        </TooltipTrigger>
        <TooltipContent
          className="poe2-tip"
          side={side}
          sideOffset={6}
          showArrow={false}
          onEscapeKeyDown={leaveEscape}
        >
          {name}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
