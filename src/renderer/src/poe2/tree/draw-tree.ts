import { gameArt, type ArtRequest } from '../art/game-art/game-art'
import type { NameBox } from './draw-names'
import { drawFarDots, drawPlain, drawPoints, halfDrawn } from './draw-points'
import { drawLight, drawNext } from './draw-light'
import { setColor, themeColor } from './draw-set'
import { drawTrials } from './draw-trials'
import type { LineKey, SceneCell } from './scene-cells'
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
  /** Writes the names, with the marks of the sets out of the points. */
  words?: () => readonly NameBox[]
  /** The one to take now, larger than the others and with its light. */
  next?: TreePoint | null
  light?: TreeLight | null
  /** Lit alone, with nothing stepping back. */
  spot?: TreeLight | null
  /** Getting closer or farther: the drawings are cut to size in the quickest way. */
  isRough?: boolean
  /** The map itself, where what is drawn is larger than it. */
  frame?: Size
  /** The next one is drawn by who asked, with `drawNextPoint`. */
  isNextApart?: boolean
  /** The light behind the tree is drawn by who asked. */
  isUnlit?: boolean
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

const NOBODY: readonly LineKey[] = ['tree off', 'ascendancy off']
const OWNED: readonly LineKey[] = [
  ...(['later', 'next', 'on'] as const).flatMap(
    (state) => [`tree ${state}`, `ascendancy ${state}`] as const
  ),
  'set 1 asked',
  'set 2 asked',
  'set 1 on',
  'set 2 on'
]
/** A road the person has: dark around it, its light and the line itself, in pixels. */
const OWN = [
  ['--poe2-background', 7, 0.7],
  [null, 7, 0.24],
  [null, 2.8, 1]
] as const

function strokesOf(
  context: CanvasRenderingContext2D,
  key: LineKey
): readonly { color: string; pixels: number; strength: number; isBroken?: true }[] {
  const [of, second, third] = key.split(' ')
  const state = of === 'set' ? third : second
  if (state === 'off') {
    return [{ color: themeColor(context, '--poe2-tree-road'), pixels: 1, strength: 0.75 }]
  }
  const color =
    of === 'set'
      ? setColor(context, second === '1' ? 1 : 2)
      : themeColor(context, `--poe2-tree-${state === 'on' ? 'own' : 'missing'}`)
  return state === 'on'
    ? OWN.map(([name, pixels, strength]) => ({
        color: name ? themeColor(context, name) : color,
        pixels,
        strength
      }))
    : [{ color, pixels: 1.4, strength: 0.9, isBroken: true }]
}

function drawLines(view: View, cells: readonly SceneCell[], keys: readonly LineKey[]): void {
  const { context, scale } = view
  for (const key of keys) {
    const paths = cells.flatMap((cell) => cell.lines.get(key) ?? [])
    if (paths.length === 0) {
      continue
    }
    for (const { color, pixels, strength, isBroken } of strokesOf(context, key)) {
      context.strokeStyle = color
      context.globalAlpha = strength
      context.lineWidth = pixels / scale
      context.setLineDash(isBroken ? [5 / scale, 4 / scale] : [])
      paths.forEach((path) => context.stroke(path))
    }
  }
  context.globalAlpha = 1
  context.setLineDash([])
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

const pointOn =
  ({ x, y, scale }: Camera, size: Size) =>
  (point: TreePoint): TreePoint | null => {
    const atX = (point.x - x) * scale + size.width / 2
    const atY = (point.y - y) * scale + size.height / 2
    const room = Math.max(20, 130 * scale)
    const isSeen = atX > -room && atY > -room && atX < size.width + room && atY < size.height + room
    return isSeen ? { ...point, x: atX, y: atY } : null
  }

function toTree(context: CanvasRenderingContext2D, { x, y, scale }: Camera, size: Size): void {
  context.translate(size.width / 2, size.height / 2)
  context.scale(scale, scale)
  context.translate(-x, -y)
}

const cellsSeen = (scene: TreeScene, seen: Box): readonly SceneCell[] =>
  scene.cells.filter(({ box }) => touches(box, seen, EDGE))

/** Less in a small frame, where the least sizes would cover each other. */
const roomOf = ({ width }: Size): number => Math.min(1, Math.max(0.6, width / 620))

/** The one to take now, over the others. */
export function drawNextPoint(
  context: CanvasRenderingContext2D,
  next: TreePoint,
  camera: Camera,
  size: Size,
  frame = size
): void {
  const { scale } = camera
  const half = Math.max(24, halfDrawn(next, scale, roomOf(frame)) * 1.25)
  const x = (next.x - camera.x) * scale + size.width / 2
  const y = (next.y - camera.y) * scale + size.height / 2
  const reach = half * 1.5
  if (x > -reach && y > -reach && x < size.width + reach && y < size.height + reach) {
    drawNext(context, { ...next, x, y }, half, window.devicePixelRatio || 1)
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
  const { light, next, frame = size, isRough } = marks
  const withoutSets = marks.words !== undefined
  const room = roomOf(frame)
  const seen = seenBy(camera, size)
  const view: View = { context, seen, scale, density }
  const cells = cellsSeen(scene, seen)
  const toScreen = pointOn(camera, size)
  context.setTransform(density, 0, 0, density, 0, 0)
  context.clearRect(0, 0, size.width, size.height)
  context.imageSmoothingQuality = isRough ? 'low' : 'medium'
  if (!light && !marks.isUnlit) {
    drawLight(context, scene, { camera, size, next, frame })
  }
  toTree(context, camera, size)
  drawBackdrop(view, scene)
  drawLines(view, cells, NOBODY)
  drawFarDots(context, cells, scale, room, isRough)
  context.setTransform(density, 0, 0, density, 0, 0)
  drawPlain(context, cells, { scale, density, toScreen })
  toTree(context, camera, size)
  drawLines(view, cells, OWNED)
  context.setTransform(density, 0, 0, density, 0, 0)
  drawPoints(context, scene, { scale, density, room, toScreen, withoutSets })
  if (next && !marks.isNextApart) {
    drawNextPoint(context, next, camera, size, frame)
  }
  if (light) {
    context.fillStyle = SHADE
    context.fillRect(0, 0, size.width, size.height)
    const lit = { ...scene, marked: light.points, planned: [] }
    drawPoints(context, lit, { scale, density, room, toScreen, withoutSets })
    marks.words?.()
  } else {
    const names = marks.words?.() ?? []
    const halfOf = (point: TreePoint): number => halfDrawn(point, scale, room)
    drawTrials(context, scene, names, { camera, size, halfOf })
  }
  drawMarks(context, marks, camera, size)
}

/** What is lit or chosen, over everything else. */
export function drawMarks(
  context: CanvasRenderingContext2D,
  marks: TreeMarks,
  camera: Camera,
  size: Size
): void {
  const { scale } = camera
  const { light } = marks
  toTree(context, camera, size)
  for (const glow of [light, marks.spot]) {
    if (glow) {
      drawGlow(context, glow, glow === light ? 2 : 3.5, scale)
    }
  }
  drawRings(context, marks, scale)
}
