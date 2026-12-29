import { themeColor } from '../draw-set'
import type { NameBox } from '../draw-names'
import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import type { NameWay } from './name-way'
import { placeBeside, placeByGroup, threadOf, type Placed } from './place-words'
import { isInside, reachOf, toScreen, WordRoom, type WordBox, type WordView } from './word-room'

const SANS = "'Poe2 Inter', Arial, sans-serif"
const SERIF = "'Poe2 Lora', Georgia, serif"
/** Of the letters of the room. */
const NEXT = 1.7
const LEAST = 12
/** As the map opens, and how many more each time it is twice as near. */
const REGIONS = 6
const MORE = 9
/** One name for each part of the tree: how far its neighbours are, on the screen. */
const PARTS = { x: 170, y: 84 }
/** From here on the points nobody has say their names too. */
const REST_FROM = 0.17
/** From farther than this a thin line goes to the point. */
const BESIDE = 13

/** What is kept from one drawing to the next, so that a name does not jump while the map is moved. */
export type WordsKept = {
  scale: number
  /** The scale the map opened at. */
  opened: number
  readonly places: Map<number | string, { dx: number; dy: number; apart: number }>
}
export const nothingKept = (): WordsKept => ({ scale: 0, opened: 0, places: new Map() })

type Asked = WordView & {
  way: NameWay
  next: TreePoint | null | undefined
  /** Only these, while a kind of point is lit. */
  only?: readonly TreePoint[]
  seals: readonly HTMLElement[]
  isMoved: boolean
  isMoving: boolean
  kept: WordsKept
}

const isBig = ({ node }: TreePoint): boolean => node.kind === 'notable' || node.kind === 'keystone'

const weightOf = (point: TreePoint): number =>
  (point.node.kind === 'keystone' ? 6 : 0) +
  (point.node.ascendancy ? 1 : 0) +
  Math.min(3, point.node.stats.length) +
  (stateOf(point) === 'on' ? 4 : stateOf(point) === 'later' ? 2 : 0)

/** The dark of the page itself, ending softly: never the edge of a box. */
function drawFade(context: CanvasRenderingContext2D, box: WordBox): void {
  const dark = themeColor(context, '--poe2-background')
  const [wide, tall] = [box.halfWide * 1.5, box.halfTall * 2.6]
  context.save()
  context.translate(box.x, box.y)
  context.scale(1, tall / wide)
  const fade = context.createRadialGradient(0, 0, 0, 0, 0, wide)
  fade.addColorStop(0, `color-mix(in srgb, ${dark} 66%, transparent)`)
  fade.addColorStop(0.5, `color-mix(in srgb, ${dark} 38%, transparent)`)
  fade.addColorStop(1, 'transparent')
  context.fillStyle = fade
  context.fillRect(-wide, -wide, wide * 2, wide * 2)
  context.restore()
}

function drawThread(
  context: CanvasRenderingContext2D,
  from: { x: number; y: number; reach: number },
  box: WordBox
): void {
  const { x1, y1, x2, y2 } = threadOf(from, box)
  context.beginPath()
  context.moveTo(x1, y1)
  context.lineTo(x2, y2)
  context.globalAlpha = 0.5
  context.strokeStyle = themeColor(context, '--poe2-text')
  context.lineWidth = 1
  context.stroke()
  context.globalAlpha = 1
}

type Spot = { x: number; y: number }

/** The names and the marks of the sets, each where there is nothing under it. Finding those places is
 *  slow: while the map moves each goes with its own point, and finds a better one once it stops. */
export function drawWords(context: CanvasRenderingContext2D, asked: Asked): readonly NameBox[] {
  const { way, scene, camera, next, seals, kept, only } = asked
  if (!asked.isMoved || kept.opened === 0) {
    kept.opened = camera.scale
  }
  const before = new Map(kept.places)
  const isQuick = asked.isMoving && before.size > 0 && !only
  const room = isQuick ? null : new WordRoom(asked)
  if (room) {
    kept.places.clear()
  }
  const isSameScale = kept.scale === camera.scale
  kept.scale = room ? camera.scale : 0
  const letter = Math.max(LEAST, Number.parseFloat(getComputedStyle(context.canvas).fontSize) || 0)
  const boxes: WordBox[] = []

  /** Where it already was, if it still fits there, or the place found for it. */
  const placed = (
    key: number | string,
    from: Spot,
    half: { wide: number; tall: number },
    find: (room: WordRoom) => Placed | null
  ): Placed | null => {
    const known = before.get(key)
    const old = known && {
      apart: known.apart,
      box: {
        x: from.x + known.dx,
        y: from.y + known.dy,
        halfWide: half.wide,
        halfTall: half.tall
      }
    }
    const now = !room
      ? old && isInside(old.box, asked)
        ? old
        : null
      : old && isSameScale && room.under(old.box)
        ? old
        : find(room)
    if (now && room) {
      const { box, apart } = now
      kept.places.set(key, { dx: box.x - from.x, dy: box.y - from.y, apart })
      room.take(box)
    }
    if (now) {
      boxes.push(now.box)
    }
    return now ?? null
  }

  const write = (point: TreePoint): boolean => {
    const at = { ...toScreen(asked, point), reach: reachOf(point, asked) }
    const isNext = point === next
    const pixels = isNext ? letter * NEXT : Math.max(LEAST, letter * 0.96)
    context.font = `500 ${pixels}px ${isNext ? SERIF : SANS}`
    const half = {
      wide: context.measureText(point.node.name).width / 2 + 3,
      tall: pixels * 0.62
    }
    const place = placed(point.node.id, at, half, (free) => placeBeside(free, at, half, !isNext))
    if (!place) {
      return false
    }
    const { box, apart } = place
    if (way === 'regions') {
      drawFade(context, box)
    }
    if (apart > BESIDE) {
      drawThread(context, at, box)
    }
    context.save()
    context.fillStyle = themeColor(context, '--poe2-text')
    context.globalAlpha = isNext ? 1 : stateOf(point) === 'off' ? 0.6 : 0.78
    context.shadowColor = themeColor(context, '--poe2-background')
    context.shadowBlur = isNext ? 9 : 4
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    // The second time only makes its shadow darker.
    for (let time = isNext ? 0 : 1; time < 2; time += 1) {
      context.fillText(point.node.name, box.x, box.y + 1)
    }
    context.restore()
    return true
  }

  if (next && !only) {
    write(next)
  }
  for (const seal of seals) {
    const set = Number(seal.dataset.set)
    const own = [...scene.marked, ...scene.planned].filter((point) => point.set === set)
    const half = { wide: seal.offsetWidth / 2, tall: seal.offsetHeight / 2 }
    const place =
      own[0] && !only
        ? placed(`set ${set}`, toScreen(asked, own[0]), half, (free) => {
            const box = placeByGroup(free, asked, own, half)
            return box && { box, apart: 0 }
          })
        : null
    seal.style.visibility = place ? 'visible' : 'hidden'
    if (place) {
      const [x, y] = [place.box.x - half.wide, place.box.y - half.tall]
      seal.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
  }
  if (way === 'regions') {
    if (room) {
      writeRegions(asked, write)
    } else {
      before.forEach((_, key) => {
        const point = typeof key === 'number' && key !== next?.node.id && scene.byId.get(key)
        if (point) {
          write(point)
        }
      })
    }
  }
  return boxes.map(({ x, y, halfWide }) => ({ x, y, half: halfWide }))
}

/** One big point of each part of the tree, the most important first, and more from nearer. */
function writeRegions(asked: Asked, write: (point: TreePoint) => boolean): void {
  const { scene, camera, next, kept, only } = asked
  const points = only ?? (camera.scale >= REST_FROM ? scene.points : scene.marked)
  const most = REGIONS + Math.max(0, Math.round(MORE * Math.log2(camera.scale / kept.opened)))
  const shown: Spot[] = []
  const wanted = points
    .filter((point) => point !== next && isBig(point) && point.node.name)
    .map((point) => ({ point, ...toScreen(asked, point) }))
    .filter((at) => isInside({ ...at, halfWide: 0, halfTall: 0 }, asked))
    .sort((a, b) => weightOf(b.point) - weightOf(a.point) || a.point.node.id - b.point.node.id)
  for (const { point, x, y } of wanted) {
    if (shown.length >= most) {
      return
    }
    const isCrowded = shown.some(
      (one) => Math.abs(one.x - x) < PARTS.x && Math.abs(one.y - y) < PARTS.y
    )
    if (!isCrowded && write(point)) {
      shown.push({ x, y })
    }
  }
}
