import { useRef } from 'react'
import type { MovingCamera } from './moving-camera'
import { handPress, type HandPress } from './PointClicks'
import { useMapWheel } from './use-map-wheel'

const CLICK_SLACK = 4
/** A finger has no way to read a point but to rest on it. */
const LONG_MS = 450
const KEY_PAN = 60
export const ZOOM_STEP = 1.6

type At = { x: number; y: number }

/** Mouse, fingers, wheel and keys on a map's canvas. */
export function useMapHand(parts: {
  canvas: React.RefObject<HTMLCanvasElement | null>
  camera: MovingCamera
  /** The camera moved, or has somewhere to go. */
  onMove: () => void
  /** Asked for with the zero key. */
  onHome: () => void
  onHover: (at: At | null, isTouch: boolean) => void
  /** `isLong`: a finger that rested there. */
  onPress: (at: At, press: { isLong: boolean; hand: HandPress }) => void
}): Pick<
  React.DOMAttributes<HTMLCanvasElement>,
  | 'onPointerDown'
  | 'onPointerMove'
  | 'onPointerUp'
  | 'onPointerCancel'
  | 'onPointerLeave'
  | 'onKeyDown'
> {
  const { canvas, camera, onMove, onHome, onHover, onPress } = parts
  const held = useRef(new Map<number, At>())
  const isFar = useRef(false)
  const since = useRef(0)
  useMapWheel(canvas, camera, () => {
    // Whoever comes closer with the button down is not pressing a point.
    isFar.current = true
    onMove()
  })

  const at = (event: React.PointerEvent): At => ({
    x: event.nativeEvent.offsetX,
    y: event.nativeEvent.offsetY
  })
  const letGo = (event: React.PointerEvent): void => {
    held.current.delete(event.pointerId)
    camera.isHeld = held.current.size > 0
  }
  return {
    onPointerDown: (event) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      isFar.current = held.current.size > 0 || event.button !== 0
      since.current = event.timeStamp
      held.current.set(event.pointerId, at(event))
      camera.isHeld = true
    },
    onPointerMove: (event) => {
      const now = at(event)
      const from = held.current.get(event.pointerId)
      if (!from) {
        onHover(now, event.pointerType === 'touch')
        return
      }
      const [dx, dy] = [now.x - from.x, now.y - from.y]
      if (!isFar.current && Math.hypot(dx, dy) <= CLICK_SLACK) {
        return
      }
      isFar.current = true
      const other = [...held.current].find(([id]) => id !== event.pointerId)?.[1]
      held.current.set(event.pointerId, now)
      if (other) {
        const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
        const before = Math.max(1, Math.hypot(from.x - other.x, from.y - other.y))
        camera.drag(dx / 2, dy / 2)
        camera.pinch(Math.hypot(now.x - other.x, now.y - other.y) / before, middle)
      } else {
        camera.drag(dx, dy)
      }
      onMove()
    },
    onPointerUp: (event) => {
      const wasPress = held.current.has(event.pointerId) && !isFar.current
      letGo(event)
      if (wasPress) {
        const isLong = event.pointerType === 'touch' && event.timeStamp - since.current > LONG_MS
        onPress(at(event), { isLong, hand: handPress(event) })
      }
    },
    onPointerCancel: letGo,
    onPointerLeave: (event) => onHover(null, event.pointerType === 'touch'),
    onKeyDown: (event) => {
      // With these the keys are the app's: Ctrl and + is the size of its text.
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      }
      const pans: Record<string, readonly [number, number] | undefined> = {
        ArrowLeft: [KEY_PAN, 0],
        ArrowRight: [-KEY_PAN, 0],
        ArrowUp: [0, KEY_PAN],
        ArrowDown: [0, -KEY_PAN]
      }
      const pan = pans[event.key]
      if (pan) {
        event.preventDefault()
        camera.glide(...pan)
      } else if (event.key === '+' || event.key === '=') {
        camera.zoom(ZOOM_STEP)
      } else if (event.key === '-') {
        camera.zoom(1 / ZOOM_STEP)
      } else if (event.key === '0') {
        onHome()
        return
      } else {
        return
      }
      onMove()
    }
  }
}
