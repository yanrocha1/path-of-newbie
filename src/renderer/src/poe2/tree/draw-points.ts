import { gameArt, type ArtRequest, type ArtState, type FrameOf } from '../art/game-art/game-art'
import { drawGem, drawMine } from './draw-jewel'
import { drawLeaving } from './draw-leaving'
import { drawSet } from './draw-set'
import { stateOf, type SceneCell } from './scene-cells'
import type { TreePoint, TreeScene } from './tree-scene'

type Kind = TreePoint['node']['kind']

/** Half of the drawing's width in the tree's units, as the game sizes them. */
const FRAME_HALF: Record<Kind, number> = {
  small: 54,
  notable: 80,
  keystone: 120,
  jewel: 76,
  'class-start': 0,
  'ascendancy-start': 50,
  mastery: 0
}
const ICON_HALF: Record<Kind, number> = {
  small: 37,
  notable: 54,
  keystone: 82,
  jewel: 0,
  'class-start': 0,
  'ascendancy-start': 0,
  mastery: 0
}
/** An ascendancy's own frames bring some empty space around them. */
const OWN_FRAME_HALF: Partial<Record<Kind, number>> = { small: 80, notable: 100 }
const JEWEL_HALF = 72
const EMBLEM_HALF = 190

/** From here on a small point shows its icon; before it, a dot. */
const ICONS_FROM = 0.075
const PLAIN = 0.42
const FULL_TURN = Math.PI * 2
const DOTS: Record<ArtState, string> = {
  off: '#6e644f',
  later: '#b7a894',
  next: '#ffb37d',
  on: '#ffd785'
}
const BIG_DOT = '#988560'
const EMPTY = '#17120f'

/** The least half width in pixels, so that what matters is seen from any distance. */
const LEAST: Record<'on' | 'next' | 'later', Partial<Record<Kind, number>>> = {
  on: { small: 2.6, notable: 8, keystone: 11, jewel: 7 },
  next: { small: 5, notable: 9, keystone: 11, jewel: 8 },
  later: { small: 2.4, notable: 6.5, keystone: 10, jewel: 6 }
}
/** With the ring of its set and that of the next one around it. */
const NEXT_IN_SET = 9
const ATTRIBUTE_ICONS = {
  str: 'passives/plusstrength',
  dex: 'passives/plusdexterity',
  int: 'passives/plusintelligence'
} as const

function put(
  context: CanvasRenderingContext2D,
  art: ArtRequest,
  at: { x: number; y: number },
  half: number,
  density: number
): boolean {
  const piece = gameArt(art, half * 2 * density)
  if (piece) {
    const height = (half * piece.height) / piece.width
    const { image, x, y, width } = piece
    const top = at.y - height
    context.drawImage(image, x, y, width, piece.height, at.x - half, top, half * 2, height * 2)
  }
  return piece !== null
}

export function drawIcon(
  context: CanvasRenderingContext2D,
  point: TreePoint,
  half: number,
  density: number,
  shown = 1
): void {
  const { x, y, attribute, icon } = point
  const name = attribute ? ATTRIBUTE_ICONS[attribute] : icon
  context.fillStyle = EMPTY
  if (!name) {
    context.beginPath()
    context.arc(x, y, half * 1.1, 0, FULL_TURN)
    context.fill()
    return
  }
  const state = stateOf(point)
  context.fillRect(x - half, y - half, half * 2, half * 2)
  context.globalAlpha = shown * (state === 'on' ? 1 : state === 'off' ? 0.7 : 0.78)
  const drawn = put(context, { kind: 'icon', name }, point, half, density)
  context.globalAlpha = shown
  if (!drawn) {
    // No drawing for it in the game's files: a plain mark, never another point's icon.
    context.fillStyle = DOTS[state]
    context.beginPath()
    context.arc(x, y, half * 0.3, 0, FULL_TURN)
    context.fill()
  }
}

const isSocket = (point: TreePoint): boolean => point.node.kind === 'jewel'

/** The quiet ember of a point the author wrote about, on the edge of its frame. */
function drawNoted(context: CanvasRenderingContext2D, { x, y }: TreePoint, half: number): void {
  context.beginPath()
  context.arc(x + half * 0.7, y - half * 0.7, Math.max(2.5, half * 0.2), 0, FULL_TURN)
  context.fillStyle = DOTS.next
  context.fill()
  context.strokeStyle = EMPTY
  context.lineWidth = 1.5
  context.stroke()
}

/** One point with its icon and frame. The context is in pixels here; `half` is the frame's. */
function drawPoint(
  context: CanvasRenderingContext2D,
  point: TreePoint,
  pixels: number,
  density: number,
  shown = 1
): void {
  const { node, frame, jewel } = point
  const state = stateOf(point)
  const own = frame !== undefined && node.ascendancy !== undefined
  const half = FRAME_HALF[node.kind] * pixels
  if (half === 0) {
    return
  }
  if (!isSocket(point) && node.kind !== 'ascendancy-start') {
    drawIcon(context, point, ICON_HALF[node.kind] * pixels, density, shown)
  }
  const of = node.kind as FrameOf
  const frameHalf = own ? (OWN_FRAME_HALF[node.kind] ?? FRAME_HALF[node.kind]) * pixels : half
  put(context, { kind: 'frame', of, state, own: frame }, point, frameHalf, density)
  if (point.held) {
    const isDrawn =
      jewel !== undefined &&
      put(context, { kind: 'jewel', name: jewel }, point, JEWEL_HALF * pixels, density)
    if (!isDrawn) {
      drawGem(context, point, half * 0.5)
    }
    if (point.held === 'mine') {
      drawMine(context, point, half, DOTS.next)
    }
  }
  if (point.noted) {
    drawNoted(context, point, half)
  }
  if (state === 'next' || state === 'later') {
    context.strokeStyle = DOTS[state]
    context.lineWidth = state === 'next' ? 2 : 1.4
    // A broken line: the build asks for it, and the person does not have it yet.
    context.setLineDash([4, 3])
    context.beginPath()
    context.arc(point.x, point.y, point.radius * (pixels / point.size) + 2.5, 0, FULL_TURN)
    context.stroke()
    context.setLineDash([])
  }
}

const ORDER_FROM = 0.055

/** Its number in the route, over the corner of the point; from far only the next one has room. */
function drawOrder(
  context: CanvasRenderingContext2D,
  point: TreePoint,
  half: number,
  scale: number,
  order: number
): void {
  const isNext = point.planned === 'next'
  if (scale < ORDER_FROM && !isNext) {
    return
  }
  const size = isNext ? 15 : 12
  const x = Math.round(point.x + half * 0.75)
  const y = Math.round(point.y - half * 0.75)
  context.font = `700 ${size}px sans-serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const width = context.measureText(String(order)).width + 8
  context.fillStyle = isNext ? DOTS.next : EMPTY
  context.strokeStyle = DOTS[isNext ? 'next' : 'later']
  context.lineWidth = 1
  context.beginPath()
  context.roundRect(x - width / 2, y - size * 0.65, width, size * 1.3, 4)
  context.fill()
  context.stroke()
  context.fillStyle = isNext ? EMPTY : DOTS.next
  context.fillText(String(order), x, y + 0.5)
  context.textAlign = 'start'
}

function drawDot(
  context: CanvasRenderingContext2D,
  point: TreePoint,
  half: number,
  state: ArtState
): void {
  context.beginPath()
  context.arc(point.x, point.y, half, 0, FULL_TURN)
  context.fillStyle = state === 'on' ? DOTS.on : EMPTY
  context.fill()
  if (state !== 'on') {
    context.strokeStyle = DOTS[state]
    context.lineWidth = state === 'next' ? 2 : 1.4
    context.stroke()
  }
}

/** Half of a point of the person or of the plan, in pixels. */
export function halfDrawn(point: TreePoint, scale: number, room: number): number {
  const { kind } = point.node
  const state = stateOf(point)
  if (point.set && state === 'next' && !point.numbered) {
    return Math.max(FRAME_HALF[kind] * scale * point.size, NEXT_IN_SET * room)
  }
  // One to give back is a thing to do, as the next one is.
  const least =
    state === 'off' ? 0 : (LEAST[point.leaving || point.set ? 'next' : state][kind] ?? 2.4)
  return Math.max(FRAME_HALF[kind] * scale * point.size, least * room)
}

type PointsView = {
  scale: number
  density: number
  /** Places a point in the screen's pixels, where all of this is drawn. */
  toScreen: (point: TreePoint) => TreePoint | null
}

/** The tree nobody asked for is there, and steps back. */
export function drawPlain(
  context: CanvasRenderingContext2D,
  cells: readonly SceneCell[],
  { scale, density, toScreen }: PointsView
): void {
  if (scale < ICONS_FROM) {
    return
  }
  context.globalAlpha = PLAIN
  for (const point of cells.flatMap((cell) => cell.plain)) {
    const at = toScreen(point)
    if (at) {
      drawPoint(context, at, scale * point.size, density, PLAIN)
    }
  }
  context.globalAlpha = 1
}

export function drawPoints(
  context: CanvasRenderingContext2D,
  scene: TreeScene,
  view: PointsView & {
    /** 1, or less in a small frame, where the least sizes would cover each other. */
    room: number
    /** The marks of the sets have to be read from far. */
    isFar?: boolean
    withoutSets?: boolean
  }
): void {
  const { scale, density, room, toScreen, isFar } = view
  const { emblem } = scene.backdrop
  for (const point of emblem ? scene.marked : []) {
    const at = point.node.kind === 'class-start' ? toScreen(point) : null
    if (at && emblem) {
      const half = Math.max(EMBLEM_HALF * scale, 14)
      put(context, { kind: 'emblem', name: emblem }, at, half, density)
    }
  }
  // The next one last, over the numbers of the others.
  const planned = scene.planned.toSorted(
    (a, b) => Number(a.planned === 'next') - Number(b.planned === 'next')
  )
  const numbers: (() => void)[] = []
  const inOrder = [...planned, ...scene.marked]
  const hasSets = inOrder.some(({ set }) => set)
  if (hasSets) {
    // From far the thick rings of what they have would cover the next one.
    inOrder.sort((a, b) => Number(a.planned === 'next') - Number(b.planned === 'next'))
  }
  for (const point of inOrder) {
    const at = toScreen(point)
    const state = stateOf(point)
    const natural = FRAME_HALF[point.node.kind] * scale * point.size
    if (!at || natural === 0 || state === 'off') {
      continue
    }
    const half = halfDrawn(point, scale, room)
    if (half < 4) {
      drawDot(context, at, half, state)
      if (at.noted) {
        drawNoted(context, at, 4)
      }
    } else {
      drawPoint(context, at, half / FRAME_HALF[point.node.kind], density)
    }
    if (point.set) {
      drawSet(context, at, half, isFar, view.withoutSets)
    }
    if (point.leaving) {
      drawLeaving(context, at, point.set ? half + 4 : half, hasSets)
    }
    if (point.order !== undefined) {
      numbers.push(() => drawOrder(context, at, half, scale, point.order ?? 0))
    }
  }
  // Over every icon.
  numbers.forEach((draw) => draw())
}

/** From far the points without a mark are dots, one stroke for each square of the tree. */
export function drawFarDots(
  context: CanvasRenderingContext2D,
  cells: readonly SceneCell[],
  scale: number,
  room: number,
  /** Quicker to draw, and as small as they are nobody sees corners while they move. */
  isRough = false
): void {
  if (scale >= ICONS_FROM) {
    return
  }
  context.lineCap = isRough ? 'square' : 'round'
  context.strokeStyle = DOTS.off
  context.lineWidth = Math.max(84, (1.9 * room) / scale)
  cells.forEach((cell) => context.stroke(cell.smallDots))
  context.strokeStyle = BIG_DOT
  context.lineWidth = Math.max(136, (4 * room) / scale)
  cells.forEach((cell) => context.stroke(cell.bigDots))
  context.lineCap = 'butt'
}
