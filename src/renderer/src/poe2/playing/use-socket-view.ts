import { useEffect } from 'react'
import type { PlayingJewels } from '../../../../shared/poe2/windows/playing-jewels'
import type { MovingCamera } from '../tree/moving-camera'
import { inSight, type Part } from '../tree/in-sight'
import { fit, type Camera, type Size } from '../tree/tree-camera'
import type { TreePoint, TreeScene } from '../tree/tree-scene'
import { around } from './uncovered'

/** What the line that asks for the socket covers. */
const UNDER_THE_LINE = 78

export const NO_JEWELS: PlayingJewels = { sockets: [], mine: [] }

export const socketsOn = (scene: TreeScene, { sockets, asks }: PlayingJewels): TreePoint[] =>
  (asks?.among ?? sockets).flatMap((id) => scene.byId.get(id) ?? [])

/** All of them inside the part that is free. */
function cameraFor(points: readonly TreePoint[], size: Size, part: Part): Camera | null {
  if (points.length === 0) {
    return null
  }
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)]
  const box = {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys)
  }
  const room = { width: part.right - part.left, height: part.bottom - part.top }
  const { x, y, scale } = fit(box, room)
  return {
    x: x + (size.width / 2 - (part.left + part.right) / 2) / scale,
    y: y + (size.height / 2 - (part.top + part.bottom) / 2) / scale,
    scale
  }
}

/** Brings the socket whose turn it is into sight, or all of them while the person chooses one. */
export function useSocketView(of: {
  readonly map: React.RefObject<HTMLElement | null>
  readonly camera: MovingCamera
  readonly scene: TreeScene
  readonly size: Size | null
  readonly free: Parameters<typeof around>[2]
  readonly jewels: PlayingJewels
  readonly redraw: () => void
}): void {
  const { map, camera, scene, size, free, jewels, redraw } = of
  const isChoosing = jewels.choosing !== undefined
  const openId = jewels.open?.socket
  useEffect(() => {
    const { now } = camera
    const point = scene.byId.get(openId ?? -1)
    if (!now || !size) {
      return
    }
    const part = inSight(map.current, size, free)
    if (isChoosing) {
      const all = cameraFor(socketsOn(scene, jewels), size, {
        ...part,
        top: part.top + UNDER_THE_LINE
      })
      if (all) {
        camera.goTo(all)
      }
    } else if (point) {
      const x = (point.x - now.x) * now.scale + size.width / 2
      const y = (point.y - now.y) * now.scale + size.height / 2
      const { left, right, top, bottom } = part
      if (x > left && x < right && y > top && y < bottom) {
        return
      }
      camera.goTo(around([point], size, free) ?? { x: point.x, y: point.y, scale: now.scale })
    } else {
      return
    }
    camera.isMoved = true
    redraw()
    // Only when another socket has its turn.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, isChoosing, size !== null])
}
