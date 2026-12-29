import type { NameBox } from '../draw-names'
import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import { drawName } from './draw-name'
import { isClear, placeNext, type NextSide } from './next-word'
import { placeBeside, placeByGroup, type Placed } from './place-words'
import { isInside, toScreen, WordRoom, type WordBox, type WordView } from './word-room'

const SANS = "'Poe2 Inter', Arial, sans-serif"
const SERIF = "'Poe2 Lora', Georgia, serif"
/** Of the letters of the room. */
const NEXT = 1.7
const COMMON = 0.96
/** Where there is no room for the large ones near the point. */
const SMALL_NEXT = 1.25
const LEAST = 12
/** How many more each time it is twice as near as it opened. */
const MORE = 16
/** One name for each part of the tree: how far its neighbours are, on the screen. */
const PARTS = { x: 170, y: 84 }
/** From a group to the mark of its set. Where there is no place that near, the mark goes without its
 *  words, which the column has. */
const NEAR_GROUP = 40

type Spot = { x: number; y: number }

/** What is kept from one drawing to the next, so that a name does not jump while the map is moved. */
export type WordsKept = {
  scale: number
  /** The scale the map opened at. */
  opened: number
  readonly places: Map<number | string, Kept>
  next: NextSide | null
  /** The next one, where only the names of what is near are said, once its own was. */
  said: number | null
}
type Kept = { dx: number; dy: number; turn: Spot; apart: number; isSmall: boolean }
export const nothingKept = (): WordsKept => ({
  scale: 0,
  opened: 0,
  places: new Map(),
  next: null,
  said: null
})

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
  /** The common names and the marks of the sets, while the map gets closer or farther. */
  away: 'here' | 'going' | 'gone'
  /** The scale of the picture that goes along while the map moves. */
  copied?: number | undefined
  /** Over the map, for the common names; the next one is written on the map itself. */
  layer: CanvasRenderingContext2D
  kept: WordsKept
}

type Shown = Asked & WordView

const weightOf = (point: TreePoint): number =>
  (point.node.kind === 'keystone' ? 6 : 0) +
  (point.node.ascendancy ? 1 : 0) +
  Math.min(3, point.node.stats.length) +
  { next: 9, on: 4, later: 2, off: 0 }[stateOf(point)]

/** The names and the marks of the sets, each where there is nothing under it. Finding those places is
 *  slow: while the map is dragged each goes with its own point. While it gets closer or farther only
 *  the name of the next point stays. */
export function drawWords(context: CanvasRenderingContext2D, given: Asked): readonly NameBox[] {
  const { look, camera, seals, kept, only, isMoving, copied, away } = given
  // The points of the picture that goes along grow with it.
  const grown = isMoving && copied ? camera.scale / copied : 1
  const reachOf: WordView['reachOf'] = (point, view) =>
    grown === 1
      ? look.reachOf(point, view)
      : Math.max(
          look.reachOf(point, view),
          look.reachOf(point, { ...view, camera: { ...camera, scale: copied! } }) * grown
        )
  const asked: Shown = { ...given, reachOf }
  const { scene } = asked
  if (!asked.isMoved || kept.opened === 0) {
    kept.opened = camera.scale
  }
  if (kept.said !== asked.next?.node.id) {
    kept.said = null
  }
  const first = look.saysNext || kept.said !== null ? asked.next : null
  const boxes: WordBox[] = [...(asked.taken ?? [])]
  const written = boxes.length
  const made: { room?: WordRoom } = {}
  const roomNow = (): WordRoom => {
    if (!made.room) {
      made.room = new WordRoom(asked)
      boxes.forEach((box) => made.room!.take(box))
    }
    return made.room
  }
  const isPlacing = !isMoving || Boolean(only)
  const letter = Math.max(LEAST, Number.parseFloat(getComputedStyle(context.canvas).fontSize) || 0)
  const wideOf = (words: string, font: string): number => {
    context.font = font
    return context.measureText(words).width / 2 + 3
  }

  if (first && !only) {
    const fontOf = (isSmall: boolean): { pixels: number; font: string } => {
      const pixels = look.saysNext
        ? letter * (isSmall ? SMALL_NEXT : NEXT)
        : Math.max(LEAST, letter * COMMON)
      const font = `500 ${pixels}px ${look.saysNext ? SERIF : SANS}`
      return { pixels, font }
    }
    const { name } = first.node
    const reach = look.reachOf(first, asked)
    const found = placeNext(kept.next, {
      view: asked,
      point: first,
      reach,
      halfOf: (isSmall) => {
        const { pixels, font } = fontOf(isSmall)
        return { wide: wideOf(name, font), tall: pixels * 0.62 }
      },
      taken: boxes,
      how: !isMoving ? 'still' : away === 'here' ? 'dragged' : 'zoomed',
      isFresh: !asked.isMoved,
      room: roomNow
    })
    if (found) {
      kept.next = found.side
      boxes.push(found.place.box)
      made.room?.take(found.place.box)
      const from = { ...toScreen(asked, first), reach }
      const { font } = fontOf(found.side.isSmall)
      drawName(context, { name, font, from, place: found.place, tone: 1, isLarge: look.saysNext })
    }
  }

  const { layer } = asked
  const density = window.devicePixelRatio || 1
  layer.setTransform(density, 0, 0, density, 0, 0)
  layer.clearRect(0, 0, asked.size.width, asked.size.height)
  const before = new Map(kept.places)
  if (away === 'gone' || (away === 'going' && !isMoving)) {
    kept.places.clear()
    return boxes.slice(written).map(({ x, y, halfWide }) => ({ x, y, half: halfWide }))
  }
  if (isPlacing) {
    kept.places.clear()
  }
  const isSameScale = kept.scale === camera.scale
  kept.scale = isPlacing ? camera.scale : 0

  /** Where it already was, if it still fits there, or the place found for it. */
  const placed = (
    key: number | string,
    from: Spot,
    half: { wide: number; tall: number },
    find: () => Placed | null,
    isSmall = false
  ): Placed | null => {
    const known = before.get(key)
    const old = known && {
      apart: known.apart,
      turn: known.turn,
      box: {
        x: from.x + known.dx,
        y: from.y + known.dy,
        halfWide: half.wide,
        halfTall: half.tall
      }
    }
    if (!isPlacing) {
      // On its way out it is gone at once where it would touch something.
      const stays =
        old && (away === 'here' ? isInside(old.box, asked) : isClear(asked, old.box, boxes))
      if (stays) {
        boxes.push(old.box)
        return old
      }
      if (away !== 'here') {
        kept.places.delete(key)
      }
      return null
    }
    const now = old && isSameScale && roomNow().under(old.box) ? old : find()
    if (now) {
      const { box, apart, turn } = now
      kept.places.set(key, { dx: box.x - from.x, dy: box.y - from.y, turn, apart, isSmall })
      roomNow().take(box)
      boxes.push(box)
    }
    return now
  }

  const write = (point: TreePoint): boolean => {
    const at = { ...toScreen(asked, point), reach: reachOf(point, asked) }
    const pixels = Math.max(LEAST, letter * COMMON)
    const font = `500 ${pixels}px ${SANS}`
    const half = { wide: wideOf(point.node.name, font), tall: pixels * 0.62 }
    const place = placed(point.node.id, at, half, () => placeBeside(roomNow(), at, half, 'nothing'))
    if (place) {
      const tone = stateOf(point) === 'off' ? 0.6 : 0.78
      drawName(layer, { name: point.node.name, font, from: at, place, tone, isLarge: false })
      if (isPlacing && point === asked.next) {
        const { turn, apart } = place
        kept.said = point.node.id
        kept.next = { id: point.node.id, turn, apart, isSmall: false, at: camera.scale }
      }
    }
    return place !== null
  }

  for (const seal of seals) {
    const set = Number(seal.dataset.set)
    const own = scene.points.filter((point) => point.set === set && stateOf(point) !== 'off')
    const key = `set ${set}`
    const mark = seal.firstElementChild as HTMLElement
    const sizeOf = (isSmall: boolean) => {
      seal.toggleAttribute('data-small', isSmall)
      const { offsetWidth, offsetHeight } = isSmall ? mark : seal
      return { isSmall, half: { wide: offsetWidth / 2, tall: offsetHeight / 2 } }
    }
    let as = sizeOf(!isPlacing && before.get(key)?.isSmall === true)
    const group = own[0] && !only ? toScreen(asked, own[0]) : null
    if (group && isPlacing && !placeByGroup(roomNow(), asked, own, as.half, NEAR_GROUP)) {
      const small = sizeOf(true)
      as = placeByGroup(roomNow(), asked, own, small.half, NEAR_GROUP * 2) ? small : sizeOf(false)
    }
    const place =
      group &&
      placed(
        key,
        group,
        as.half,
        () => {
          const box = placeByGroup(roomNow(), asked, own, as.half)
          return box && { box, apart: 0, turn: { x: 0, y: 0 } }
        },
        as.isSmall
      )
    seal.style.visibility = place ? 'visible' : 'hidden'
    if (place) {
      const [x, y] = [place.box.x - as.half.wide, place.box.y - as.half.tall]
      seal.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
  }
  if (isPlacing) {
    writeNear(asked, write)
  } else {
    const byId = new Map(scene.points.map((point) => [point.node.id, point]))
    before.forEach((_, key) => {
      const point = typeof key === 'number' && key !== first?.node.id && byId.get(key)
      if (point) {
        write(point)
      }
    })
  }
  return boxes.slice(written).map(({ x, y, halfWide }) => ({ x, y, half: halfWide }))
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
        !((look.saysNext || kept.said === point.node.id) && stateOf(point) === 'next') &&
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
