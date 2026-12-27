import { useLayoutEffect, useState, type RefObject } from 'react'

/** `wide` fits whole. In the others the panel is taller than the room: `low` keeps its two columns,
 *  `narrow` has one. The same sizes as in styles/poe2-playing.css. */
export type RoomSize = 'wide' | 'low' | 'narrow'

const LOW = 680
const NARROW = 620
/** A standing monitor has the height for everything. */
const TALL = 1000

export function roomSize(width: number, height: number): RoomSize {
  if (width === 0 || height === 0) {
    return 'wide'
  }
  if (width <= NARROW || (width <= height && height < TALL)) {
    return 'narrow'
  }
  return height <= LOW ? 'low' : 'wide'
}

export function useRoomSize(room: RefObject<HTMLElement | null>): RoomSize {
  const [size, setSize] = useState<RoomSize>('wide')
  useLayoutEffect(() => {
    const box = room.current
    if (!box) {
      return undefined
    }
    const measure = (): void => setSize(roomSize(box.offsetWidth, box.offsetHeight))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box)
    return () => watch.disconnect()
  }, [room])
  return size
}
