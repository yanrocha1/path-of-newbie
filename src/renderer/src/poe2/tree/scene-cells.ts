import type { ArtState } from '../art/game-art/game-art'
import type { Box, TreeLine, TreePoint } from './tree-scene'

type LineOf = 'tree' | 'ascendancy'
export type LineKey = `${LineOf} ${ArtState}` | `set ${1 | 2} ${'on' | 'asked'}`

/** One square of the tree, with everything that starts in it. */
export type SceneCell = {
  box: Box
  /** Those of the person and of the plan are drawn apart, over all the others. */
  plain: readonly TreePoint[]
  /** Each a dot when seen from far. */
  smallDots: Path2D
  bigDots: Path2D
  lines: ReadonlyMap<LineKey, Path2D>
}

const CELL = 2600

type Making = {
  box: Box
  plain: TreePoint[]
  smallDots: Path2D
  bigDots: Path2D
  lines: Map<LineKey, Path2D>
}

export const stateOf = (point: TreePoint): ArtState =>
  point.marked ? 'on' : (point.planned ?? 'off')

function lineState({ from, to, marked }: TreeLine): ArtState {
  if (marked) {
    return 'on'
  }
  const [a, b] = [stateOf(from), stateOf(to)]
  if (a === 'off' || b === 'off') {
    return 'off'
  }
  return a === 'next' || b === 'next' ? 'next' : 'later'
}

/** The way to a point of a set of weapons counts only with it, and has its colour. */
function keyOf(line: TreeLine): LineKey {
  const { from, to } = line
  const state = lineState(line)
  const set = [from.set, to.set].find((one) => one === 1 || one === 2)
  if (set && state !== 'off') {
    return `set ${set as 1 | 2} ${state === 'on' ? 'on' : 'asked'}`
  }
  return `${from.node.ascendancy ? 'ascendancy' : 'tree'} ${state}`
}

function grow(box: Box, x: number, y: number): void {
  box.minX = Math.min(box.minX, x)
  box.minY = Math.min(box.minY, y)
  box.maxX = Math.max(box.maxX, x)
  box.maxY = Math.max(box.maxY, y)
}

/** The shorter way round the circle, as the game goes. */
export function arcOf({ from, to, bend }: Pick<TreeLine, 'from' | 'to' | 'bend'>): {
  x: number
  y: number
  radius: number
  start: number
  end: number
} | null {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const distance = Math.hypot(dx, dy)
  const radius = Math.abs(bend)
  if (bend === 0 || distance === 0 || radius < distance / 2) {
    return null
  }
  const aside = Math.sqrt(radius ** 2 - distance ** 2 / 4) * Math.sign(bend)
  const x = from.x + dx / 2 + (aside * dy) / distance
  const y = from.y + dy / 2 - (aside * dx) / distance
  const start = Math.atan2(from.y - y, from.x - x)
  return { x, y, radius, start, end: Math.atan2(to.y - y, to.x - x) }
}

function addLine(path: Path2D, line: TreeLine): void {
  const { from, to } = line
  path.moveTo(from.x, from.y)
  const arc = arcOf(line)
  if (arc) {
    const turn = (arc.end - arc.start + Math.PI * 4) % (Math.PI * 2)
    path.arc(arc.x, arc.y, arc.radius, arc.start, arc.end, turn > Math.PI)
  } else {
    path.lineTo(to.x, to.y)
  }
}

export function cellsOf(
  points: readonly TreePoint[],
  lines: readonly TreeLine[]
): readonly SceneCell[] {
  const cells = new Map<string, Making>()
  const cellAt = ({ x, y }: { x: number; y: number }): Making => {
    const key = `${Math.floor(x / CELL)} ${Math.floor(y / CELL)}`
    const known = cells.get(key)
    if (known) {
      return known
    }
    const made: Making = {
      box: { minX: x, minY: y, maxX: x, maxY: y },
      plain: [],
      smallDots: new Path2D(),
      bigDots: new Path2D(),
      lines: new Map()
    }
    cells.set(key, made)
    return made
  }
  for (const line of lines) {
    const { from, to } = line
    const cell = cellAt(from)
    const key = keyOf(line)
    const path = cell.lines.get(key) ?? new Path2D()
    cell.lines.set(key, path)
    addLine(path, line)
    grow(cell.box, from.x, from.y)
    grow(cell.box, to.x, to.y)
  }
  for (const point of points) {
    const { x, y, node } = point
    if (stateOf(point) !== 'off' || node.kind === 'class-start') {
      continue
    }
    const cell = cellAt(point)
    grow(cell.box, x, y)
    cell.plain.push(point)
    // A round cap on almost no line is a dot as wide as the pen, so one path serves every zoom.
    const dots = node.kind === 'small' ? cell.smallDots : cell.bigDots
    dots.moveTo(x, y)
    dots.lineTo(x + 0.01, y)
  }
  return [...cells.values()]
}
