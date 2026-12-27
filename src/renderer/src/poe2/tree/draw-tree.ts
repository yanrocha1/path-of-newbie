import { gameArt, type ArtRequest, type ArtState } from '../art/game-art/game-art'
import { drawNames } from './draw-names'
import { drawFarDots, drawPoints, halfDrawn } from './draw-points'
import { drawTrials } from './draw-trials'
import type { SceneCell } from './scene-cells'
import { seenBy, type Camera, type Size } from './tree-camera'
import type { Box, TreePoint, TreeScene } from './tree-scene'

/** Half widths in the tree's units, as the game sizes its own drawings. */
const HERO_HALF = 1500
const RING_HALF = 2000
/** Up to here from the middle, as a part of its half width, there is nothing drawn. */
const RING_HOLE = 0.5
const PATTERN_HALF = 380
const PATTERNS_FROM = 0.045
const VEIL = 1330
/** Beyond the squares, for the frames and curves of points near their edges. */
const EDGE = 320
const FULL_TURN = Math.PI * 2
const CHOSEN = '#fff6ea'
/** What stands between the lit points and the rest. */
const SHADE = '#100f0ea6'

/** The points of one kind, lit together while the others step back. */
export type TreeLight = { points: readonly TreePoint[]; tone: string }

export type TreeMarks = {
  chosen: TreePoint | null
  under: TreePoint | null
  names: boolean
  light?: TreeLight | null
  /** Lit alone, with nothing stepping back. */
  spot?: TreeLight | null
}

type View = { context: CanvasRenderingContext2D; seen: Box; scale: number; density: number }

const touches = (a: Box, b: Box, room: number): boolean =>
  a.maxX + room > b.minX &&
  a.minX - room < b.maxX &&
  a.maxY + room > b.minY &&
  a.minY - room < b.maxY

function put(view: View, art: ArtRequest, x: number, y: number, half: number): void {
  const box = { minX: x - half, maxX: x + half, minY: y - half, maxY: y + half }
  const piece = touches(box, view.seen, 0)
    ? gameArt(art, half * 2 * view.scale * view.density)
    : null
  if (piece) {
    const { image, width, height } = piece
    const tall = (half * height) / width
    view.context.drawImage(
      image,
      piece.x,
      piece.y,
      width,
      height,
      x - half,
      y - tall,
      half * 2,
      tall * 2
    )
  }
}

/** The rings are two of the largest drawings: not even read while the map shows only their empty
 *  middle, or a place beyond them. */
export function seesRing({ minX, maxX, minY, maxY }: Box): boolean {
  const nearest = Math.hypot(Math.max(minX, -maxX, 0), Math.max(minY, -maxY, 0))
  const farthest = Math.hypot(Math.max(-minX, maxX), Math.max(-minY, maxY))
  return nearest < RING_HALF && farthest > RING_HALF * RING_HOLE
}

function drawBackdrop(view: View, { backdrop }: TreeScene): void {
  const { context } = view
  const { hero, startsAt, covered, patterns = [] } = backdrop
  if (hero) {
    put(view, { kind: 'background', name: hero }, 0, 0, HERO_HALF)
    if (covered) {
      const veil = context.createRadialGradient(0, 0, 0, 0, 0, VEIL)
      veil.addColorStop(0, '#0d0a0999')
      veil.addColorStop(0.75, '#0d0a0980')
      veil.addColorStop(1, '#0d0a0900')
      context.fillStyle = veil
      context.beginPath()
      context.arc(0, 0, VEIL, 0, FULL_TURN)
      context.fill()
    }
    if (!seesRing(view.seen)) {
      return drawPatterns(view, patterns)
    }
    put(view, { kind: 'background', name: 'ring' }, 0, 0, RING_HALF)
    if (startsAt !== undefined) {
      context.save()
      context.rotate(Math.PI / 2 + startsAt)
      // The place it is seen from is told before turning it.
      const whole = { minX: -Infinity, minY: -Infinity, maxX: Infinity, maxY: Infinity }
      put({ ...view, seen: whole }, { kind: 'background', name: 'ring-lit' }, 0, 0, RING_HALF)
      context.restore()
    }
  }
  drawPatterns(view, patterns)
}

function drawPatterns(view: View, patterns: NonNullable<TreeScene['backdrop']['patterns']>): void {
  const { context, scale } = view
  if (scale < PATTERNS_FROM) {
    return
  }
  for (const { name, x, y, lit } of patterns) {
    context.globalAlpha = lit ? 0.6 : 0.14
    put(view, { kind: 'background', name }, x, y, PATTERN_HALF)
  }
  context.globalAlpha = 1
}

const ORDER: readonly ArtState[] = ['off', 'later', 'next', 'on']
/** Thinner than this the strokes of a line cannot be told apart. */
const LAYERS_FROM = 1.6
const FAR_LINES: Record<ArtState, { color: string; pixels: number }> = {
  off: { color: '#4f4738', pixels: 0.8 },
  later: { color: '#7fa3bd', pixels: 1.4 },
  next: { color: '#ffb37d', pixels: 1.8 },
  on: { color: '#ffcf7d', pixels: 2.4 }
}

function drawLines(view: View, cells: readonly SceneCell[]): void {
  const { context, scale } = view
  for (const state of ORDER) {
    for (const of of ['tree', 'ascendancy'] as const) {
      const paths = cells.flatMap((cell) => cell.lines.get(`${of} ${state}`) ?? [])
      if (paths.length === 0) {
        continue
      }
      const look = gameArt({ kind: 'line', state, ...(of === 'tree' ? {} : { of }) })
      const isFar = (look.at(-2)?.width ?? 0) * scale < LAYERS_FROM
      const { color, pixels } = FAR_LINES[state]
      const strokes = isFar ? [{ color, width: pixels / scale }] : look
      for (const { color: strokeStyle, width } of strokes) {
        context.strokeStyle = strokeStyle
        context.lineWidth = width
        paths.forEach((path) => context.stroke(path))
      }
    }
  }
}

function drawGlow(
  context: CanvasRenderingContext2D,
  { points, tone }: TreeLight,
  pixels: number,
  scale: number
): void {
  context.save()
  context.strokeStyle = tone
  context.shadowColor = tone
  context.shadowBlur = 14
  context.lineWidth = pixels / scale
  for (const point of points) {
    context.beginPath()
    context.arc(point.x, point.y, Math.max(point.radius, 8 / scale) + 3 / scale, 0, FULL_TURN)
    context.stroke()
  }
  context.restore()
}

function drawRings(context: CanvasRenderingContext2D, marks: TreeMarks, scale: number): void {
  for (const point of [marks.under, marks.chosen]) {
    if (point) {
      context.strokeStyle = CHOSEN
      context.lineWidth = (point === marks.chosen ? 2.6 : 1.6) / scale
      context.beginPath()
      context.arc(point.x, point.y, Math.max(point.radius, 6 / scale) + 5 / scale, 0, FULL_TURN)
      context.stroke()
    }
  }
}

export function drawTree(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  camera: Camera,
  size: Size,
  marks: TreeMarks
): void {
  const density = window.devicePixelRatio || 1
  const { scale } = camera
  const room = Math.min(1, Math.max(0.6, size.width / 620))
  const seen = seenBy(camera, size)
  const view: View = { context, seen, scale, density }
  const cells = scene.cells.filter(({ box }) => touches(box, seen, EDGE))
  context.setTransform(density, 0, 0, density, 0, 0)
  context.clearRect(0, 0, size.width, size.height)
  context.imageSmoothingQuality = 'medium'
  context.translate(size.width / 2, size.height / 2)
  context.scale(scale, scale)
  context.translate(-camera.x, -camera.y)
  drawBackdrop(view, scene)
  drawLines(view, cells)
  drawFarDots(context, cells, scale, room)
  context.setTransform(density, 0, 0, density, 0, 0)
  const toScreen = (point: TreePoint): TreePoint | null => {
    const x = (point.x - camera.x) * scale + size.width / 2
    const y = (point.y - camera.y) * scale + size.height / 2
    const room = Math.max(20, 130 * scale)
    const isSeen = x > -room && y > -room && x < size.width + room && y < size.height + room
    return isSeen ? { ...point, x, y } : null
  }
  drawPoints(context, scene, cells, { scale, density, room, toScreen })
  const { light } = marks
  if (light) {
    context.fillStyle = SHADE
    context.fillRect(0, 0, size.width, size.height)
    const lit = { ...scene, marked: light.points, planned: [] }
    drawPoints(context, lit, [], { scale, density, room, toScreen })
    if (marks.names) {
      drawNames(context, lit, [], camera, size)
    }
  } else {
    const plain = marks.names ? cells.flatMap((cell) => cell.plain) : []
    const names = marks.names ? drawNames(context, scene, plain, camera, size) : []
    const halfOf = (point: TreePoint): number => halfDrawn(point, scale, room)
    drawTrials(context, scene, names, { camera, size, halfOf })
  }
  context.translate(size.width / 2, size.height / 2)
  context.scale(scale, scale)
  context.translate(-camera.x, -camera.y)
  for (const glow of [light, marks.spot]) {
    if (glow) {
      drawGlow(context, glow, glow === light ? 2 : 3.5, scale)
    }
  }
  drawRings(context, marks, scale)
}
