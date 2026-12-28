import { gameArt, type ArtRequest } from '../../art/game-art/game-art'
import { arcOf } from '../../tree/scene-cells'
import type { Camera, Size } from '../../tree/tree-camera'
import type { TreeLine } from '../../tree/tree-scene'
import { drawName } from './draw-main-name'
import { halfOf, READ_FROM, type MainPoint, type MainScene } from './main-scene'

const TURN = Math.PI * 2
const DARK = '#100f0e'
const GOLD = '#ffcf7d'
const EMBER = '#ffb37d'
const LIGHT = '#fff6ea'
/** Of another character: the gold of a placed one, faded and in dashes. */
const HELD = '#a98f63'
const FONT = "'Poe2 Inter', Arial, sans-serif"
const TITLE_FONT = "'Poe2 Lora', Georgia, serif"
/** What is out of the part on the screen. */
const AWAY = 0.32

const LINES = {
  on: { color: '#d9a95c', width: 3 },
  next: { color: EMBER, width: 3 },
  off: { color: '#6a5f55', width: 1.6 }
} as const

export type MainMarks = {
  /** With its card open. */
  readonly open: number | null
  readonly under: number | null
  /** The next one says its name; not when its card does. */
  readonly namesNext: boolean
  /** Only these are in full light. */
  readonly lit: ReadonlySet<number> | null
}

type At = { x: number; y: number }
type Drawn = { point: MainPoint; at: At; half: number }

function outline(context: CanvasRenderingContext2D, { point, at }: Drawn, half: number): void {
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

function putArt(
  context: CanvasRenderingContext2D,
  art: ArtRequest,
  { x, y }: At,
  half: number,
  density: number
): void {
  const piece = gameArt(art, half * 2 * density)
  if (piece) {
    const tall = (half * piece.height) / piece.width
    const { image, width, height } = piece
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

function drawLine(
  context: CanvasRenderingContext2D,
  line: TreeLine,
  camera: Camera,
  toScreen: (at: At) => At
): void {
  const { from, to } = line
  const isNext = (a: TreeLine['from'], b: TreeLine['from']): boolean =>
    a.marked && b.planned === 'next'
  const look = LINES[line.marked ? 'on' : isNext(from, to) || isNext(to, from) ? 'next' : 'off']
  context.strokeStyle = look.color
  context.lineWidth = look.width
  context.beginPath()
  const arc = arcOf(line)
  if (arc) {
    const middle = toScreen(arc)
    const turned = Math.atan2(Math.sin(arc.end - arc.start), Math.cos(arc.end - arc.start))
    context.arc(middle.x, middle.y, arc.radius * camera.scale, arc.start, arc.end, turned < 0)
  } else {
    const [a, b] = [toScreen(from), toScreen(to)]
    context.moveTo(a.x, a.y)
    context.lineTo(b.x, b.y)
  }
  context.stroke()
}

function drawGlow(context: CanvasRenderingContext2D, { at, half }: Drawn): void {
  const glow = context.createRadialGradient(at.x, at.y, half * 0.8, at.x, at.y, half * 3)
  glow.addColorStop(0, '#ff9a5670')
  glow.addColorStop(1, '#ff9a5600')
  context.fillStyle = glow
  context.beginPath()
  context.arc(at.x, at.y, half * 3, 0, TURN)
  context.fill()
}

function strokeOf(context: CanvasRenderingContext2D, { isHeld }: MainPoint): void {
  context.setLineDash(isHeld ? [4, 3] : [])
  context.stroke()
  context.setLineDash([])
}

/** From afar there is no room for a drawing: gold is placed, and the next one stands out. */
function drawDot(context: CanvasRenderingContext2D, drawn: Drawn): void {
  const { point, half } = drawn
  const isNext = point.planned === 'next'
  if (isNext) {
    drawGlow(context, { ...drawn, half: half * 2 })
  }
  outline(context, drawn, half)
  context.fillStyle = point.marked ? GOLD : isNext ? EMBER : DARK
  context.fill()
  context.strokeStyle = point.marked ? GOLD : isNext ? EMBER : point.isHeld ? HELD : '#9a8b7c'
  context.lineWidth = 1.4
  strokeOf(context, point)
  if (isNext) {
    outline(context, drawn, half + 5)
    context.lineWidth = 2
    context.stroke()
  }
}

function drawPoint(context: CanvasRenderingContext2D, drawn: Drawn, density: number): void {
  const { point, at, half } = drawn
  const isNext = point.planned === 'next'
  const isSoon = point.order !== undefined
  if (isNext) {
    drawGlow(context, drawn)
  }
  outline(context, drawn, half)
  context.fillStyle = point.choice ? '#2b2016' : DARK
  context.fill()
  context.save()
  context.clip()
  const light = context.globalAlpha
  context.globalAlpha =
    light *
    (point.choice
      ? 0.16
      : point.marked || isNext
        ? 1
        : isSoon
          ? 0.9
          : point.planned || point.isHeld
            ? 0.5
            : 0.25)
  if (point.icon) {
    putArt(context, { kind: 'icon', name: point.icon }, at, half * 1.06, density)
  }
  context.restore()
  if (point.choice) {
    context.fillStyle = GOLD
    context.font = `650 ${Math.round(half * 1.15)}px ${TITLE_FONT}`
    context.textAlign = 'center'
    context.textBaseline = 'alphabetic'
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText(
      String(point.choice)
    )
    context.fillText(String(point.choice), at.x, at.y + (up - down) / 2)
  }
  outline(context, drawn, half)
  context.strokeStyle = point.marked
    ? GOLD
    : isNext
      ? EMBER
      : isSoon
        ? '#c9b39c'
        : point.isHeld
          ? HELD
          : point.planned
            ? '#7d7064'
            : '#4d453e'
  context.lineWidth = isNext ? 3.4 : point.marked ? 2.4 : isSoon || point.isHeld ? 2 : 1.4
  strokeOf(context, point)
  if (isNext) {
    outline(context, drawn, half + 6)
    context.lineWidth = 1.4
    context.stroke()
  }
}

/** The letters of the number of the next one and of the others. */
const orderSize = ({ planned }: MainPoint): number => (planned === 'next' ? 18 : 14)

/** The middle of a point's number, off the circle on whichever side it is. */
function orderAt({ point, at, half }: Drawn): At {
  const size = orderSize(point)
  const wide = String(point.order).length * size * 0.32
  const off = half * (point.point === 'choice' ? 1.1 : 1) + (point.planned === 'next' ? 10 : 5)
  return {
    x: at.x + Math.cos(point.aside) * (off + wide),
    y: at.y + Math.sin(point.aside) * (off + size * 0.4)
  }
}

function drawOrder(context: CanvasRenderingContext2D, drawn: Drawn): void {
  const { point } = drawn
  if (point.order === undefined) {
    return
  }
  const isNext = point.planned === 'next'
  const text = String(point.order)
  const { x, y } = orderAt(drawn)
  context.font = `700 ${orderSize(point)}px ${FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.strokeStyle = DARK
  context.lineWidth = 5
  context.lineJoin = 'round'
  context.strokeText(text, x, y)
  context.fillStyle = isNext ? EMBER : '#f0d3b8'
  context.fillText(text, x, y)
}

const ORDER = (point: MainPoint): number =>
  point.planned === 'next' ? 3 : point.marked ? 2 : point.order === undefined ? 0 : 1

export function screenOf(camera: Camera, size: Size): (at: At) => At {
  return ({ x, y }) => ({
    x: (x - camera.x) * camera.scale + size.width / 2,
    y: (y - camera.y) * camera.scale + size.height / 2
  })
}

export function drawMain(
  context: CanvasRenderingContext2D,
  scene: MainScene,
  camera: Camera,
  size: Size,
  marks: MainMarks
): void {
  const density = window.devicePixelRatio || 1
  const toScreen = screenOf(camera, size)
  const lightOf = (...ids: readonly number[]): number =>
    !marks.lit || ids.some((id) => marks.lit?.has(id)) ? 1 : AWAY
  context.setTransform(density, 0, 0, density, 0, 0)
  context.clearRect(0, 0, size.width, size.height)
  context.imageSmoothingQuality = 'high'
  const isDone = ({ marked }: TreeLine): number => Number(marked)
  for (const line of scene.lines.toSorted((a, b) => isDone(a) - isDone(b))) {
    context.globalAlpha = lightOf(line.from.node.id, line.to.node.id)
    drawLine(context, line, camera, toScreen)
  }
  const isFar = camera.scale < READ_FROM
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
  for (const one of drawn) {
    const { point, at, half } = one
    context.globalAlpha = lightOf(point.node.id)
    if (point.point === 'start' && scene.emblem) {
      putArt(context, { kind: 'emblem', name: scene.emblem }, at, half * 1.5, density)
      continue
    }
    if (isFar) {
      drawDot(context, one)
    } else {
      drawPoint(context, one, density)
      drawOrder(context, one)
    }
    if (point.node.id === marks.open || point.node.id === marks.under) {
      context.globalAlpha = 1
      outline(context, one, half + (point.planned === 'next' ? 6 : 4))
      context.strokeStyle = LIGHT
      context.lineWidth = 1.8
      context.stroke()
    }
  }
  context.globalAlpha = 1
  const others = drawn.flatMap((one) => [
    { ...one.at, half: one.half },
    ...(one.point.order === undefined
      ? []
      : [{ ...orderAt(one), half: orderSize(one.point) * 0.7 }])
  ])
  for (const one of drawn) {
    const { id } = one.point.node
    if (id === marks.under || (marks.namesNext && one.point.planned === 'next')) {
      if (id !== marks.open && one.point.point !== 'start') {
        // The card or the guide says the next one too, so its name covers nothing.
        const of = { ...one.at, half: one.half + 8 }
        drawName(context, one.point.title, of, others, size, id !== marks.under)
      }
    }
  }
}
