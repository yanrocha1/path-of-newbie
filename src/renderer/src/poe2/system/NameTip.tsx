import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/** The tip takes the Esc for itself, and the person meant the window under it. */
function closeWindowToo({ target }: KeyboardEvent): void {
  const element = target instanceof Element ? target : null
  element?.closest<HTMLDialogElement>('dialog[open]')?.requestClose()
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
          onEscapeKeyDown={closeWindowToo}
        >
          {name}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
