import { themeColor } from '../draw-set'
import type { NameBox } from '../draw-names'
import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import { placeBeside, placeByGroup, threadOf, type Placed } from './place-words'
import { isInside, toScreen, WordRoom, type WordBox, type WordView } from './word-room'

const SANS = "'Poe2 Inter', Arial, sans-serif"
const SERIF = "'Poe2 Lora', Georgia, serif"
/** Of the letters of the room. */
const NEXT = 1.7
/** Where the large ones would be this far from the point, smaller ones that fit nearer. */
const TIGHT = { from: 22, letters: 1.25 }
const LEAST = 12
/** How many more each time it is twice as near as it opened. */
const MORE = 16
/** One name for each part of the tree: how far its neighbours are, on the screen. */
const PARTS = { x: 170, y: 84 }
/** From a group to the mark of its set. Where there is no place that near, the mark goes without its
 *  words, which the column has. */
const NEAR_GROUP = 40
const SMALL = -1
/** From farther than this a thin line goes to the point. */
const BESIDE = 13

/** What is kept from one drawing to the next, so that a name does not jump while the map is moved. */
export type WordsKept = {
  scale: number
  /** The scale the map opened at. */
  opened: number
  readonly places: Map<number | string, { dx: number; dy: number; apart: number; pixels: number }>
}
export const nothingKept = (): WordsKept => ({ scale: 0, opened: 0, places: new Map() })

/** What each map has of its own. */
export type WordLook = Pick<WordView, 'reachOf'> & {
  /** Says its name once there is room. */
  readonly isBig: (point: TreePoint) => boolean
  /** From this scale on the points nobody has say their names too. */
  readonly restFrom: number
  /** The next one says its name from any distance, in large letters. */
  readonly saysNext: boolean
}

type Asked = Omit<WordView, 'reachOf'> & {
  look: WordLook
  next?: TreePoint | null | undefined
  /** Only these, while a kind of point is lit. */
  only?: readonly TreePoint[]
  seals: readonly HTMLElement[]
  /** Other words of the map, written before these. */
  taken?: readonly WordBox[]
  isMoved: boolean
  isMoving: boolean
  kept: WordsKept
}

type Shown = Asked & WordView

const weightOf = (point: TreePoint): number =>
  (point.node.kind === 'keystone' ? 6 : 0) +
  (point.node.ascendancy ? 1 : 0) +
  Math.min(3, point.node.stats.length) +
  { next: 9, on: 4, later: 2, off: 0 }[stateOf(point)]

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
export function drawWords(context: CanvasRenderingContext2D, given: Asked): readonly NameBox[] {
  const asked: Shown = { ...given, reachOf: given.look.reachOf }
  const { look, scene, camera, seals, kept, only } = asked
  const first = look.saysNext ? asked.next : null
  if (!asked.isMoved || kept.opened === 0) {
    kept.opened = camera.scale
  }
  const before = new Map(kept.places)
  const isQuick = asked.isMoving && before.size > 0 && !only
  const room = isQuick ? null : new WordRoom(asked)
  const byId = new Map(room ? [] : scene.points.map((point) => [point.node.id, point]))
  asked.taken?.forEach((box) => room?.take(box))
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
    find: (room: WordRoom) => Placed | null,
    pixels = 0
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
      kept.places.set(key, { dx: box.x - from.x, dy: box.y - from.y, apart, pixels })
      room.take(box)
    }
    if (now) {
      boxes.push(now.box)
    }
    return now ?? null
  }

  const write = (point: TreePoint): boolean => {
    const at = { ...toScreen(asked, point), reach: look.reachOf(point, asked) }
    const isNext = point === first
    const measured = (pixels: number) => {
      context.font = `500 ${pixels}px ${isNext ? SERIF : SANS}`
      const wide = context.measureText(point.node.name).width / 2 + 3
      return { pixels, half: { wide, tall: pixels * 0.62 } }
    }
    const known = before.get(point.node.id)
    let { pixels, half } = measured(
      !isNext ? Math.max(LEAST, letter * 0.96) : isQuick && known ? known.pixels : letter * NEXT
    )
    if (isNext && room) {
      const large = placeBeside(room, at, half, 'lines')
      const small = measured(letter * TIGHT.letters)
      const near =
        !large || large.apart > TIGHT.from ? placeBeside(room, at, small.half, 'lines') : null
      if (!large || (near && near.apart < large.apart)) {
        ;({ pixels, half } = small)
      }
    }
    const place = placed(
      point.node.id,
      at,
      half,
      (free) =>
        isNext
          ? (placeBeside(free, at, half, 'lines') ?? placeBeside(free, at, half, 'anything'))
          : placeBeside(free, at, half, 'nothing'),
      pixels
    )
    if (!place) {
      return false
    }
    context.font = `500 ${pixels}px ${isNext ? SERIF : SANS}`
    const { box, apart } = place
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

  if (first && !only) {
    write(first)
  }
  for (const seal of seals) {
    const set = Number(seal.dataset.set)
    const own = scene.points.filter((point) => point.set === set && stateOf(point) !== 'off')
    const key = `set ${set}`
    const mark = seal.firstElementChild as HTMLElement
    const wasSmall = before.get(key)?.pixels === SMALL
    const sizeOf = (isSmall: boolean) => {
      seal.toggleAttribute('data-small', isSmall)
      const { offsetWidth, offsetHeight } = isSmall ? mark : seal
      return { isSmall, half: { wide: offsetWidth / 2, tall: offsetHeight / 2 } }
    }
    let as = sizeOf(!room && wasSmall)
    const group = own[0] && !only ? toScreen(asked, own[0]) : null
    if (group && room && !placeByGroup(room, asked, own, as.half, NEAR_GROUP)) {
      const small = sizeOf(true)
      as = placeByGroup(room, asked, own, small.half, NEAR_GROUP * 2) ? small : sizeOf(false)
    }
    const place =
      group &&
      placed(
        key,
        group,
        as.half,
        (free) => {
          const box = placeByGroup(free, asked, own, as.half)
          return box && { box, apart: 0 }
        },
        as.isSmall ? SMALL : 0
      )
    seal.style.visibility = place ? 'visible' : 'hidden'
    if (place) {
      const [x, y] = [place.box.x - as.half.wide, place.box.y - as.half.tall]
      seal.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
  }
  if (room) {
    writeNear(asked, write)
  } else {
    before.forEach((_, key) => {
      const point = typeof key === 'number' && key !== first?.node.id && byId.get(key)
      if (point) {
        write(point)
      }
    })
  }
  return boxes.map(({ x, y, halfWide }) => ({ x, y, half: halfWide }))
}

/** None as the map opens. From nearer one big point of each part of the tree, the most important
 *  first, and more of them each time. */
function writeNear(asked: Shown, write: (point: TreePoint) => boolean): void {
  const { scene, camera, kept, only, look } = asked
  const isNear = camera.scale >= look.restFrom
  const points = only ?? scene.points
  const most = Math.round(MORE * Math.log2(camera.scale / kept.opened))
  const shown: Spot[] = []
  const wanted = points
    .filter(
      (point) =>
        !(look.saysNext && stateOf(point) === 'next') &&
        (isNear || point.marked) &&
        look.isBig(point) &&
        point.node.name
    )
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
