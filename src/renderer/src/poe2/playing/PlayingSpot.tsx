import { useRef } from 'react'
import type { TipSubject } from '../game-tip/tip-view'
import { useTipAnchor } from '../game-tip/use-tip-anchor'
import type { TreePoint } from '../tree/tree-scene'

const CLICK_SLACK = 4

/** One of the next points, with its number over the drawing. The map puts it in its place. */
export function PlayingSpot(props: {
  className: string
  id: number
  number: number
  /** The set of weapons it counts with. */
  set?: TreePoint['set']
  said: string
  tip: TipSubject | null
  canvas: React.RefObject<HTMLCanvasElement | null>
  keep: (element: HTMLElement | null) => void
  onPress: (event: React.MouseEvent) => void
  /** The mouse or the keyboard came to it, or left. */
  onOver?: (isOver: boolean) => void
}): React.JSX.Element {
  // Its click already takes the point or goes to it.
  const { onClick: _, ...tip } = useTipAnchor(props.tip)
  const from = useRef<{ x: number; y: number } | null>(null)
  /** It sits where a drag most often begins, so the map takes over once it is one. */
  const giveToMap = ({ pointerId, pointerType, isPrimary }: React.PointerEvent): void => {
    const at = from.current
    from.current = null
    props.canvas.current?.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        pointerId,
        pointerType,
        isPrimary,
        clientX: at?.x,
        clientY: at?.y
      })
    )
  }
  return (
    <button
      ref={props.keep}
      type="button"
      className={props.className}
      data-point={props.id}
      data-set={props.set}
      aria-label={props.said}
      onClick={props.onPress}
      {...tip}
      onPointerEnter={() => props.onOver?.(true)}
      onPointerLeave={() => props.onOver?.(false)}
      onFocus={(event) => {
        tip.onFocus?.(event)
        props.onOver?.(event.currentTarget.matches(':focus-visible'))
      }}
      onBlur={(event) => {
        tip.onBlur?.(event)
        props.onOver?.(false)
      }}
      onPointerDown={({ button, clientX: x, clientY: y, currentTarget, pointerId }) => {
        from.current = button === 0 ? { x, y } : null
        if (button === 0) {
          // A quick drag leaves so small a button in its first move.
          currentTarget.setPointerCapture(pointerId)
        }
      }}
      onPointerMove={(event) => {
        if (event.buttons === 0) {
          from.current = null
        }
        const at = from.current
        if (at && Math.hypot(event.clientX - at.x, event.clientY - at.y) > CLICK_SLACK) {
          giveToMap(event)
        }
      }}
      onPointerUp={() => {
        from.current = null
      }}
      onPointerCancel={() => {
        from.current = null
      }}
    >
      {props.number}
    </button>
  )
}
