import { gameArt, type ArtRequest } from '../../art/game-art/game-art'
import { themeColor } from '../../tree/draw-set'
import { arcOf } from '../../tree/scene-cells'
import type { Camera, Size } from '../../tree/tree-camera'
import type { TreeLine } from '../../tree/tree-scene'
import type { WordBox } from '../../tree/words/word-room'
import { halfOf, READ_FROM, wayOf, type MainPoint, type MainScene } from './main-scene'

const TURN = Math.PI * 2
const FONT = "'Poe2 Inter', Arial, sans-serif"
const TITLE_FONT = "'Poe2 Lora', Georgia, serif"
/** How far the light of the next point goes, in the shorter side of the map. */
const LIGHT_REACH = 0.32
/** And that of one pointed at in the column, in pixels. */
const SPOT_REACH = 56

type Colors = {
  readonly ground: string
  readonly road: string
  readonly own: string
  readonly ember: string
  readonly words: string
  readonly ring: string
}
const colorsOf = (context: CanvasRenderingContext2D): Colors => ({
  ground: themeColor(context, '--poe2-background'),
  road: themeColor(context, '--poe2-tree-road'),
  own: themeColor(context, '--poe2-tree-own'),
  ember: themeColor(context, '--poe2-accent'),
  words: themeColor(context, '--poe2-text'),
  ring: themeColor(context, '--poe2-tree-missing')
})

export type MainMarks = {
  /** In the column. */
  readonly open: number | null
  readonly under: number | null
  /** Pointed at in the column: with a light of its own, to be found from afar. */
  readonly spotted: number | null
  /** The next one is drawn by who asked, with `drawNextMain`. */
  readonly isNextApart?: boolean
}

type At = { x: number; y: number }
type Drawn = { point: MainPoint; at: At; half: number }
type Pen = { context: CanvasRenderingContext2D; colors: Colors; density: number }

function outline({ context }: Pen, { point, at }: Drawn, half: number): void {
  context.beginPath()
  if (point.point !== 'choice') {
    context.arc(at.x, at.y, half, 0, TURN)
    return
  }
  // A choice has six sides, and as much inside as a circle.
  for (let side = 0; side < 6; side += 1) {
    const angle = (side * TURN) / 6 - Math.PI / 2
    context.lineTo(at.x + Math.cos(angle) * half * 1.1, at.y + Math.sin(angle) * half * 1.1)
  }
  context.closePath()
}

function putArt({ context, density }: Pen, art: ArtRequest, { x, y }: At, half: number): void {
  const piece = gameArt(art, half * 2 * density)
  if (piece) {
    const { image, width, height } = piece
    const tall = (half * height) / width
    context.drawImage(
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

function drawLine(pen: Pen, line: TreeLine, camera: Camera, toScreen: (at: At) => At): void {
  const { context, colors } = pen
  const way = wayOf(line)
  context.beginPath()
  const arc = arcOf(line)
  if (arc) {
    const middle = toScreen(arc)
    const turned = Math.atan2(Math.sin(arc.end - arc.start), Math.cos(arc.end - arc.start))
    context.arc(middle.x, middle.y, arc.radius * camera.scale, arc.start, arc.end, turned < 0)
  } else {
    const [a, b] = [toScreen(line.from), toScreen(line.to)]
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
  }
  context.strokeStyle = way === 2 ? colors.own : way === 1 ? colors.ember : colors.road
  if (way > 0) {
    // The light around it: a wider line, for a shadow is slow to draw.
    context.globalAlpha = 0.13
    context.lineWidth = 9
    context.stroke()
    context.globalAlpha = 1
  }
  context.lineWidth = way > 0 ? 3 : 1.4
  context.stroke()
}

function drawLight({ context, colors }: Pen, at: At, reach: number): void {
  const light = context.createRadialGradient(at.x, at.y, 0, at.x, at.y, reach)
  light.addColorStop(0, colors.ember)
  light.addColorStop(0.55, `color-mix(in srgb, ${colors.ember} 32%, transparent)`)
  light.addColorStop(1, `color-mix(in srgb, ${colors.ember} 0%, transparent)`)
  context.fillStyle = light
  context.globalAlpha = 0.55
  context.fillRect(at.x - reach, at.y - reach, reach * 2, reach * 2)
  context.globalAlpha = 1
}

/** From afar there is no room for a drawing: cream is placed, and the next one stands out. */
function drawDot(pen: Pen, drawn: Drawn): void {
  const { context, colors } = pen
  const { point, half } = drawn
  const isNext = point.planned === 'next'
  const color = point.marked ? colors.own : isNext ? colors.ember : colors.ring
  outline(pen, drawn, half)
  context.fillStyle = point.marked || isNext ? color : colors.ground
  context.fill()
  context.strokeStyle = color
  context.lineWidth = 1.4
  context.stroke()
  if (isNext) {
    outline(pen, drawn, half + 5)
    context.stroke()
  }
}

function drawPoint(pen: Pen, drawn: Drawn): void {
  const { context, colors } = pen
  const { point, at, half } = drawn
  const isNext = point.planned === 'next'
  const isSoon = point.order !== undefined && !isNext
  outline(pen, drawn, half)
  context.fillStyle = colors.ground
  context.fill()
  context.save()
  context.clip()
  context.globalAlpha = point.choice ? 0.3 : point.marked || isNext || isSoon ? 1 : 0.42
  if (point.icon) {
    putArt(pen, { kind: 'icon', name: point.icon }, at, half * 1.1)
  }
  context.restore()
  if (point.choice) {
    const text = String(point.choice)
    context.fillStyle = colors.own
    context.font = `600 ${Math.round(half * 1.15)}px ${TITLE_FONT}`
    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } =
      context.measureText(text)
    context.fillText(text, at.x, at.y + (up - down) / 2)
  }
  outline(pen, drawn, half)
  if (point.marked) {
    context.strokeStyle = colors.own
    context.globalAlpha = 0.13
    context.lineWidth = 9
    context.stroke()
    context.globalAlpha = 1
    context.lineWidth = 2.4
  } else if (isNext) {
    context.strokeStyle = colors.ember
    context.lineWidth = Math.max(3, half * 0.09)
  } else {
    context.strokeStyle = isSoon ? colors.own : colors.road
    context.lineWidth = isSoon ? 2 : 1.4
  }
  if (isSoon) {
    context.setLineDash([5, 3.5])
  }
  context.stroke()
  context.setLineDash([])
  if (isNext) {
    outline(pen, drawn, half * 1.15)
    context.lineWidth = 1.2
    context.stroke()
  }
}

/** The number of the next one in the letters of a title, and of the others. */
function drawOrder({ context, colors }: Pen, { point, at, half }: Drawn): WordBox | null {
  if (point.order === undefined) {
    return null
  }
  const isNext = point.planned === 'next'
  const letters = isNext ? 28 : 16
  const text = String(point.order)
  context.font = isNext ? `500 ${letters}px ${TITLE_FONT}` : `700 ${letters}px ${FONT}`
  const wide = context.measureText(text).width / 2
  const off = half * (isNext ? 1.15 : 1) + (isNext ? 6 : 8)
  const x = at.x + Math.cos(point.aside) * (off + wide)
  const y = at.y + Math.sin(point.aside) * (off + letters * 0.4)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.strokeStyle = colors.ground
  context.lineWidth = 3
  context.lineJoin = 'round'
  context.strokeText(text, x, y)
  context.fillStyle = colors.words
  context.fillText(text, x, y)
  return { x, y, halfWide: wide, halfTall: letters * 0.5 }
}

const ORDER = (point: MainPoint): number =>
  point.planned === 'next' ? 3 : point.marked ? 2 : point.order === undefined ? 0 : 1

export function screenOf(camera: Camera, size: Size): (at: At) => At {
  return ({ x, y }) => ({
    x: (x - camera.x) * camera.scale + size.width / 2,
    y: (y - camera.y) * camera.scale + size.height / 2
  })
}

/** Gives back where it wrote the numbers. */
export function drawMain(
  context: CanvasRenderingContext2D,
  scene: MainScene,
  camera: Camera,
  size: Size,
  marks: MainMarks,
  /** Of the map itself, where a copy larger than it is drawn. */
  { width, height } = size
): readonly WordBox[] {
  const density = window.devicePixelRatio || 1
  const pen: Pen = { context, colors: colorsOf(context), density }
  const toScreen = screenOf(camera, size)
  context.setTransform(density, 0, 0, density, 0, 0)
  context.clearRect(0, 0, size.width, size.height)
  context.imageSmoothingQuality = 'high'
  const drawn = scene.points
    .map((point): Drawn => ({ point, at: toScreen(point), half: halfOf(point, camera.scale) }))
    .filter(
      ({ at, half }) =>
        at.x > -half * 3 &&
        at.y > -half * 3 &&
        at.x < size.width + half * 3 &&
        at.y < size.height + half * 3
    )
    .sort((a, b) => ORDER(a.point) - ORDER(b.point))
  const next = drawn.at(-1)
  if (next?.point.planned === 'next') {
    drawLight(pen, next.at, Math.min(width, height) * LIGHT_REACH)
  }
  for (const line of scene.lines) {
    drawLine(pen, line, camera, toScreen)
  }
  const isFar = camera.scale < READ_FROM
  const numbers: WordBox[] = []
  for (const one of drawn) {
    const { point, at, half } = one
    if (point.point === 'start' && scene.emblem) {
      putArt(pen, { kind: 'emblem', name: scene.emblem }, at, half * 1.5)
    } else if (!(marks.isNextApart && point.planned === 'next')) {
      numbers.push(...drawOne(pen, one, isFar, marks))
    }
  }
  return numbers
}

function drawOne(pen: Pen, one: Drawn, isFar: boolean, marks: MainMarks): readonly WordBox[] {
  const { point, half } = one
  let number: WordBox | null = null
  const isSpotted = point.node.id === marks.spotted
  if (isSpotted) {
    drawLight(pen, one.at, Math.max(SPOT_REACH, half * 3))
  }
  if (isFar) {
    drawDot(pen, one)
  } else {
    drawPoint(pen, one)
    number = drawOrder(pen, one)
  }
  if (point.node.id === marks.open || point.node.id === marks.under || isSpotted) {
    outline(pen, one, point.planned === 'next' ? half * 1.15 + 4 : half + 4)
    pen.context.strokeStyle = pen.colors.words
    pen.context.lineWidth = 1.8
    pen.context.stroke()
  }
  return number ? [number] : []
}

/** Over the picture that goes along while the map moves: it does not grow with it. */
export function drawNextMain(
  context: CanvasRenderingContext2D,
  next: MainPoint,
  camera: Camera,
  size: Size,
  marks: MainMarks
): readonly WordBox[] {
  const pen: Pen = { context, colors: colorsOf(context), density: window.devicePixelRatio || 1 }
  const one = { point: next, at: screenOf(camera, size)(next), half: halfOf(next, camera.scale) }
  context.imageSmoothingQuality = 'high'
  return drawOne(pen, one, camera.scale < READ_FROM, marks)
}
