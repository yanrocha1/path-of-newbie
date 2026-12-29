import type { Box, TreePoint } from './tree-scene'

/** What is in the middle of the frame, and how many pixels one unit of the tree takes. */
export type Camera = { x: number; y: number; scale: number }
export type Size = { width: number; height: number }
/** A part of the frame, in its own pixels. */
export type Part = {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

const CLOSEST = 0.7
/** A few points alone do not fill the frame: what is around them matters too. */
const CLOSEST_FIT = 0.26
/** Half of a big point, which its middle does not count. */
const POINT = 130
const MARGIN = 62
/** In a narrow frame the margin gives way to the tree. */
const MOST_MARGIN = 0.09

const marginOf = ({ width, height }: Size): number =>
  Math.min(MARGIN, Math.min(width, height) * MOST_MARGIN)

export function fit(box: Box, size: Size, margin = marginOf(size)): Camera {
  const width = box.maxX - box.minX + POINT * 2
  const height = box.maxY - box.minY + POINT * 2
  return {
    x: (box.minX + box.maxX) / 2,
    y: (box.minY + box.maxY) / 2,
    scale: Math.min(
      CLOSEST_FIT,
      Math.max(1, size.width - 2 * margin) / width,
      Math.max(1, size.height - 2 * margin) / height
    )
  }
}

export const sizeOf = ({ left, top, right, bottom }: Part): Size => ({
  width: Math.max(1, right - left),
  height: Math.max(1, bottom - top)
})

/** The same look, with what was in the middle of the frame in the middle of a part of it. */
export function lookFrom(part: Part | null, size: Size, camera: Camera): Camera {
  return part
    ? {
        scale: camera.scale,
        x: camera.x + (size.width - part.left - part.right) / 2 / camera.scale,
        y: camera.y + (size.height - part.top - part.bottom) / 2 / camera.scale
      }
    : camera
}

/** The part of the tree in the frame. */
export function seenBy({ x, y, scale }: Camera, { width, height }: Size): Box {
  const across = width / 2 / scale
  const down = height / 2 / scale
  return { minX: x - across, maxX: x + across, minY: y - down, maxY: y + down }
}

/** The limits of a map. The corners of a round one are as empty as what is outside it. */
export type Bounds = Box & {
  round?: boolean
  /** Something lies over the frame: how far past the end one may look, and the farthest scale. */
  past?: number
  least?: number
}

/** Never farther than the whole tree, nor so far aside that nothing is left to see. */
export function within(camera: Camera, all: Bounds, size: Size): Camera {
  const scale = Math.min(CLOSEST, Math.max(all.least ?? fit(all, size).scale, camera.scale))
  const past = all.past ?? 0
  const middle = { x: (all.minX + all.maxX) / 2, y: (all.minY + all.maxY) / 2 }
  // The more of it is seen, the less there is to go aside for.
  const seen = Math.min(size.width, size.height) / 2 / scale
  const reach = Math.max(all.maxX - all.minX, all.maxY - all.minY) / 2 - seen / 2 + past
  const aside = Math.hypot(camera.x - middle.x, camera.y - middle.y)
  const { x, y } =
    all.round && aside > reach
      ? {
          x: middle.x + ((camera.x - middle.x) * reach) / aside,
          y: middle.y + ((camera.y - middle.y) * reach) / aside
        }
      : camera
  return {
    x: Math.min(all.maxX + past, Math.max(all.minX - past, x)),
    y: Math.min(all.maxY + past, Math.max(all.minY - past, y)),
    scale
  }
}

/** Closer or farther while the place under the mouse stays under it. */
export function zoomAt(
  camera: Camera,
  factor: number,
  at: { x: number; y: number },
  all: Bounds,
  size: Size
): Camera {
  const { scale } = within({ ...camera, scale: camera.scale * factor }, all, size)
  const dx = at.x - size.width / 2
  const dy = at.y - size.height / 2
  return within(
    {
      scale,
      x: camera.x + dx / camera.scale - dx / scale,
      y: camera.y + dy / camera.scale - dy / scale
    },
    all,
    size
  )
}

const REACH = 9

/** The point under the mouse: the nearest one, within a few pixels of its edge. */
export function pointAt(
  points: readonly TreePoint[],
  camera: Camera,
  at: { x: number; y: number },
  size: Size
): TreePoint | null {
  const x = camera.x + (at.x - size.width / 2) / camera.scale
  const y = camera.y + (at.y - size.height / 2) / camera.scale
  let best: TreePoint | null = null
  let nearest = Infinity
  for (const point of points) {
    const distance = Math.hypot(point.x - x, point.y - y)
    if (distance < nearest && distance <= point.radius + REACH / camera.scale) {
      best = point
      nearest = distance
    }
  }
  return best
}
