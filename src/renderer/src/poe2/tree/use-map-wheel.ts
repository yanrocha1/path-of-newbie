import { useEffect, useRef } from 'react'
import type { MovingCamera } from './moving-camera'

/** Longer than this between two turns of the wheel, and it is another gesture. */
const SAME_GESTURE = 250
const NOTCH = 120
/** The same notch in pixels, with Windows as it comes. */
const NOTCH_PIXELS = 100
const PINCH_PIXELS = 20
const ZOOM_PER_NOTCH = 0.22
/** In one event, or a wheel spun hard would jump. */
const MOST_NOTCHES = 3

/** On what holds a map and everything drawn over it: there the wheel is the map's. */
export const MAP_AREA = { 'data-map-area': '' }

/** How far the wheel turned, down being more. A part of a notch is what fine wheels send. */
function notchesOf(event: WheelEvent): number {
  if (event.ctrlKey) {
    // A pinch comes as a wheel with Ctrl, in much smaller steps; a mouse with Ctrl does not.
    return Math.max(-1, Math.min(1, event.deltaY / PINCH_PIXELS))
  }
  const old = event as WheelEvent & { wheelDeltaX?: number; wheelDeltaY?: number }
  // Shift turns the wheel of a mouse aside.
  const isAside = event.shiftKey && event.deltaY === 0
  const own = (isAside ? old.wheelDeltaX : old.wheelDeltaY) ?? 0
  const pixels = isAside ? event.deltaX : event.deltaY
  const byPixels = pixels / NOTCH_PIXELS
  const byWheel = own === 0 ? byPixels : -own / NOTCH
  // Many lines per notch in Windows make too many pixels, some small steps say they are a whole
  // notch, and a page per notch has no pixels at all.
  const notches =
    event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(byPixels) < Math.abs(byWheel)
      ? byPixels
      : byWheel
  return Math.max(-MOST_NOTCHES, Math.min(MOST_NOTCHES, notches))
}

const isSideways = ({ ctrlKey, shiftKey, deltaX, deltaY }: WheelEvent): boolean =>
  !ctrlKey && !shiftKey && Math.abs(deltaX) > Math.abs(deltaY)

/** Something over the map with more to read than it shows. */
function isInList(target: Node, area: Element): boolean {
  let at = target instanceof Element ? target : target.parentElement
  for (; at && at !== area; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY)) {
      return true
    }
  }
  return false
}

/** The wheel comes closer to the place under the cursor, whatever the mouse; only two fingers sliding
 *  aside move the map, and aside. Everything drawn over the map answers as the map does. */
export function useMapWheel(
  canvas: React.RefObject<HTMLCanvasElement | null>,
  camera: MovingCamera,
  onMove: () => void
): void {
  const moved = useRef(onMove)
  useEffect(() => {
    moved.current = onMove
  })
  useEffect(() => {
    const map =
      canvas.current?.closest<HTMLElement>('[data-map-area]') ?? canvas.current?.parentElement
    if (!map) {
      return
    }
    let gesture = { last: -Infinity, isOver: false }
    // Before the map's own: a page already scrolling does not stop because the map came under it.
    const begin = (event: WheelEvent): void => {
      const target = event.target as Node
      const isNew = event.timeStamp - gesture.last > SAME_GESTURE
      gesture = {
        last: event.timeStamp,
        // One that cannot be held already scrolled the page, and may have brought the map under it.
        isOver: isNew
          ? event.cancelable && map.contains(target) && !isInList(target, map)
          : gesture.isOver
      }
    }
    // React's own wheel listener cannot hold the page still.
    const turn = (event: WheelEvent): void => {
      const box = canvas.current?.getBoundingClientRect()
      if (!gesture.isOver || !box) {
        return
      }
      event.preventDefault()
      if (isSideways(event)) {
        camera.drag(-event.deltaX, 0)
      } else {
        camera.zoom(Math.exp(-notchesOf(event) * ZOOM_PER_NOTCH), {
          x: event.clientX - box.left,
          y: event.clientY - box.top
        })
      }
      moved.current()
    }
    window.addEventListener('wheel', begin, { passive: true, capture: true })
    map.addEventListener('wheel', turn, { passive: false })
    return () => {
      window.removeEventListener('wheel', begin, { capture: true })
      map.removeEventListener('wheel', turn)
    }
  }, [canvas, camera])
}
