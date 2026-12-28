import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import '../styles/poe2-theme.css'
import './common.css'
import './set-in.css'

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
        <TooltipContent className="poe2-tip" side={side} sideOffset={6} showArrow={false}>
          {name}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
