import type { Camera, Size } from '../../../tree/tree-camera'
import type { MainScene } from '../main-scene'

const SIDE = 230
const FARTHEST = 0.118
const CLOSEST = 0.28

/** The scale at which the tree is as wide as the frame; in a narrow one it goes on past the sides. */
export function wideScale({ all }: MainScene, { width }: Size): number {
  return Math.min(CLOSEST, Math.max(FARTHEST, width / (all.maxX - all.minX + SIDE * 2)))
}

type At = { readonly x: number; readonly y: number }
/** Where the map opens: at a point, or at a whole stretch with the point in sight. */
export type Home = At & { readonly band?: { readonly minY: number; readonly maxY: number } }

/** Where the point stands in the frame: a little high, as its card and what is done go below. */
const POINT_AT = 0.08
/** In a low frame, this near its top: the card takes the rest. */
export const LOW_FRAME = 420
const POINT_FROM_TOP = 54
/** Above and below a stretch, in the tree's units. */
const AROUND = 400

/** The same view, with the point high enough for its card to lie under it. */
export const underTop = (camera: Camera, { height }: Size, at: At): Camera => ({
  ...camera,
  y: at.y + (height / 2 - POINT_FROM_TOP) / camera.scale
})

/** The whole width around a height of the tree, or around a point where the width does not fit. */
export function wideCamera(scene: MainScene, size: Size, at: At): Camera {
  const { minX, maxX } = scene.all
  const scale = wideScale(scene, size)
  const middle = (minX + maxX) / 2
  const past = Math.max(0, (maxX - minX) / 2 + SIDE - size.width / 2 / scale)
  return { x: Math.max(middle - past, Math.min(middle + past, at.x)), y: at.y, scale }
}

export function homeCamera(scene: MainScene, size: Size, { band, ...at }: Home): Camera {
  const camera = wideCamera(scene, size, at)
  const half = size.height / 2 / camera.scale
  if (!band) {
    return size.height < LOW_FRAME
      ? underTop(camera, size, at)
      : { ...camera, y: at.y + half * 2 * POINT_AT }
  }
  const [top, bottom] = [band.minY - AROUND + half, band.maxY + AROUND - half]
  return {
    ...camera,
    y: top >= bottom ? (top + bottom) / 2 : Math.max(top, Math.min(bottom, at.y))
  }
}
