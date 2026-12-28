import { gameArtVersion } from '../art/game-art/game-art'
import type { Camera, Size } from './tree-camera'
import type { TreeScene } from './tree-scene'

/** How far the map can be dragged, in pixels, before what is behind is drawn again. */
const MARGIN = 240

type Of = { scene: TreeScene; size: Size; density: number }
type Kept = Of & { art: number; camera: Camera; layer: HTMLCanvasElement | null; isDrawn: boolean }
type Draw = (context: CanvasRenderingContext2D, camera: Camera, size: Size) => void

const kept = new WeakMap<HTMLCanvasElement, Kept>()

/** Where the camera is from the kept drawing, in whole pixels of the screen: between two of them
 *  the drawing would blur. Nothing when it no longer covers the map. */
function placeOf(from: Camera, { x, y, scale }: Camera, density: number): Camera | null {
  const away = (one: number, other: number): number =>
    Math.round((one - other) * scale * density) / density
  const [atX, atY] = [away(x, from.x), away(y, from.y)]
  return Math.max(Math.abs(atX), Math.abs(atY)) > MARGIN
    ? null
    : { scale, x: from.x + atX / scale, y: from.y + atY / scale }
}

/** What nobody has is hundreds of small drawings that never change: while the map is dragged they
 *  are one picture that moves. Gives back the camera the rest has to be drawn with. */
export function drawBehind(
  context: CanvasRenderingContext2D,
  camera: Camera,
  of: Of,
  draw: Draw
): Camera {
  const { scene, size, density } = of
  const art = gameArtVersion()
  const known = kept.get(context.canvas)
  const isSame =
    known?.scene === scene &&
    known.art === art &&
    known.camera.scale === camera.scale &&
    known.size.width === size.width &&
    known.size.height === size.height &&
    known.density === density
  const isDragged = camera.x !== known?.camera.x || camera.y !== known.camera.y
  if (!known || !isSame || (!known.isDrawn && !isDragged)) {
    // Until it is dragged a picture would serve only once, and making it costs more than drawing.
    kept.set(context.canvas, { ...of, art, camera, layer: known?.layer ?? null, isDrawn: false })
    draw(context, camera, size)
    return camera
  }
  let place = known.isDrawn ? placeOf(known.camera, camera, density) : null
  if (!place) {
    const layer = known.layer ?? document.createElement('canvas')
    const whole = { width: size.width + MARGIN * 2, height: size.height + MARGIN * 2 }
    layer.width = whole.width * density
    layer.height = whole.height * density
    const own = layer.getContext('2d')
    if (!own) {
      draw(context, camera, size)
      return camera
    }
    draw(own, camera, whole)
    Object.assign(known, { camera, layer, isDrawn: true })
    place = camera
  }
  const { layer, camera: from } = known
  if (layer) {
    const at = (away: number): number => Math.round((away * camera.scale - MARGIN) * density)
    context.save()
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.drawImage(layer, at(from.x - place.x), at(from.y - place.y))
    context.restore()
  }
  return place
}
