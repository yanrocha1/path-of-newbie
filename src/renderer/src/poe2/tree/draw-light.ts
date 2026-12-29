import { drawIcon } from './draw-points'
import { setColor, themeColor } from './draw-set'
import type { Camera, Size } from './tree-camera'
import type { TreePoint, TreeScene } from './tree-scene'

const SIDE = 128
/** In the tree's units: how far the light of one point of a set goes. */
const SET_REACH = 760
const LEAST_REACH = 60
const FULL_TURN = Math.PI * 2

const drawn = new Map<string, HTMLCanvasElement>()

/** One soft light of a colour, drawn once: a gradient for each point at each frame would be slow. */
function lightOf(color: string): HTMLCanvasElement | null {
  const known = drawn.get(color)
  if (known) {
    return known
  }
  const canvas = document.createElement('canvas')
  canvas.width = SIDE
  canvas.height = SIDE
  const context = canvas.getContext('2d')
  if (!context || !color) {
    return null
  }
  const light = context.createRadialGradient(SIDE / 2, SIDE / 2, 0, SIDE / 2, SIDE / 2, SIDE / 2)
  for (const [at, strength] of [
    [0, 100],
    [0.35, 62],
    [0.7, 18],
    [1, 0]
  ] as const) {
    light.addColorStop(at, `color-mix(in srgb, ${color} ${strength}%, transparent)`)
  }
  context.fillStyle = light
  context.fillRect(0, 0, SIDE, SIDE)
  drawn.set(color, canvas)
  return canvas
}

type View = {
  camera: Camera
  size: Size
  next?: TreePoint | null
  /** The map itself, where what is drawn is larger than it. */
  frame?: Size | undefined
}

/** Behind the tree, in the screen's pixels: where each set of weapons is, and the next point. */
export function drawLight(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  { camera, size, next, frame = size }: View
): void {
  const { scale } = camera
  const put = ({ x, y }: TreePoint, color: string, reach: number, strength: number): void => {
    const light = lightOf(color)
    const atX = (x - camera.x) * scale + size.width / 2
    const atY = (y - camera.y) * scale + size.height / 2
    const isSeen =
      atX > -reach && atY > -reach && atX < size.width + reach && atY < size.height + reach
    if (light && isSeen) {
      context.globalAlpha = strength
      context.drawImage(light, atX - reach, atY - reach, reach * 2, reach * 2)
    }
  }
  const reach = Math.max(LEAST_REACH, SET_REACH * scale)
  for (const point of scene.marked) {
    if (point.set === 1 || point.set === 2) {
      put(point, setColor(context, point.set), reach, 0.17)
    }
  }
  if (next) {
    put(next, themeColor(context, '--poe2-accent'), reachOfNext(frame), 0.62)
  }
  context.globalAlpha = 1
}

const reachOfNext = ({ width, height }: Size): number => Math.min(width, height) * 0.24

/** The next point, larger than all the others and with its own drawing: it is the one to look for. */
export function drawNext(
  context: CanvasRenderingContext2D,
  point: TreePoint,
  half: number,
  density: number
): void {
  const { x, y } = point
  context.save()
  context.beginPath()
  context.arc(x, y, half, 0, FULL_TURN)
  context.fillStyle = themeColor(context, '--poe2-background')
  context.fill()
  context.clip()
  drawIcon(context, { ...point, marked: true }, half * 0.98, density)
  context.restore()
  context.strokeStyle = themeColor(context, '--poe2-accent')
  for (const [wide, out] of [
    [Math.max(2, half * 0.13), 1],
    [1, half * 0.3]
  ] as const) {
    context.lineWidth = wide
    context.beginPath()
    context.arc(x, y, half + out, 0, FULL_TURN)
    context.stroke()
  }
}
