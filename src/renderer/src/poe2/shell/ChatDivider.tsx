import type { MouseEvent, RefObject } from 'react'
import { PanelDragHandleBand } from '@/components/pane-resize/PaneSplitResizeHandle'
import { useText } from '../i18n/use-text'
import type { ChatWidths } from './chat-width'

const STEP_PX = 16
const BIG_STEP_PX = 64

/** Between the conversation and the tabs: drag it, use the arrows, or double-click to reset. */
export function ChatDivider(props: {
  handleRef: RefObject<HTMLDivElement | null>
  widths: ChatWidths
  isResizing: boolean
  onResizeStart: (event: MouseEvent) => void
  /** null goes back to the usual width. */
  onWidthChange: (width: number | null) => void
}): React.JSX.Element {
  const { t } = useText()
  const { width, min, max } = props.widths
  return (
    <div
      ref={props.handleRef}
      className={`chat-divider panel-drag-handle is-vertical ${props.isResizing ? 'is-dragging' : ''}`}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t('resizeChat')}
      title={t('resizeChat')}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      onMouseDown={(event) => {
        if (event.button !== 0) {
          return
        }
        // The drag covers the page, so a double-click never comes back here as one.
        if (event.detail === 2) {
          props.onWidthChange(null)
        } else {
          props.onResizeStart(event)
        }
      }}
      onKeyDown={(event) => {
        if (props.isResizing || event.metaKey || event.ctrlKey || event.altKey) {
          return
        }
        const step = event.shiftKey ? BIG_STEP_PX : STEP_PX
        const next = {
          ArrowLeft: width - step,
          ArrowRight: width + step,
          Home: min,
          End: max,
          Enter: null
        }[event.key]
        if (next === undefined) {
          return
        }
        event.preventDefault()
        props.onWidthChange(next === null ? null : Math.min(max, Math.max(min, next)))
      }}
    >
      <PanelDragHandleBand />
    </div>
  )
}
