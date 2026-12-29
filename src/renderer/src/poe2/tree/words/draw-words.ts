import type { NameBox } from '../draw-names'
import { stateOf } from '../scene-cells'
import type { TreePoint } from '../tree-scene'
import { drawName } from './draw-name'
import type { LayerName, NameLayer } from './name-layer'
import { writeNear } from './near-words'
import { isClear, placeNext, touch } from './next-word'
import { placeBeside, placeByGroup, type Placed } from './place-words'
import { isInside, toScreen, WordRoom, type WordBox, type WordView } from './word-room'
import type { Settled, Spot, WordsKept } from './words-kept'

const SANS = "'Poe2 Inter', Arial, sans-serif"
const SERIF = "'Poe2 Lora', Georgia, serif"
/** Of the letters of the room. */
const NEXT = 1.7
const COMMON = 0.96
/** Where there is no room for the large ones near the point. */
const SMALL_NEXT = 1.25
const LEAST = 12
/** From a group to the mark of its set. Where there is no place that near, the mark goes without its
 *  words, which the column has. */
const NEAR_GROUP = 40

/** What each map has of its own. */
export type WordLook = Pick<WordView, 'reachOf'> & {
  /** The one to take now. */
  readonly isNext: (point: TreePoint) => boolean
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
  /** Puts the marks a map has of its own in their places, out of these words, and says where. */
  marks?: PlaceMarks | undefined
  /** Draws the map again, later. */
  later: (milliseconds: number) => void
  /** Other words of the map, written before these. */
  taken?: readonly WordBox[]
  isMoved: boolean
  isMoving: boolean
  /** The common names and the marks of the sets, while the map gets closer or farther. */
  away: 'here' | 'going' | 'gone'
  /** The scale of the picture that goes along while the map moves. */
  copied?: number | undefined
  /** Over the map, for the common names; the next one is written on the map itself. */
  layer: NameLayer
  kept: WordsKept
}

export type PlaceMarks = (taken: readonly WordBox[], away: Asked['away']) => readonly WordBox[]

export type Shown = Asked & WordView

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
  const { settled } = kept
  const of: Settled = [scene, asked.size, asked.over, asked.next, only, asked.taken, look]
  const isSettled =
    !isMoving &&
    away === 'here' &&
    settled !== null &&
    settled.of.every((one, at) => one === of[at]) &&
    settled.camera.x === camera.x &&
    settled.camera.y === camera.y &&
    settled.camera.scale === camera.scale
  kept.settled = isSettled ? settled : null
  if (kept.next?.id !== asked.next?.node.id || kept.size !== asked.size) {
    kept.next = null
    kept.hasMoved = false
  }
  kept.size = asked.size
  kept.hasMoved ||= isMoving
  let isPending = false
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

  const density = window.devicePixelRatio || 1
  context.setTransform(density, 0, 0, density, 0, 0)
  if (first && !only && (!isSettled || kept.next)) {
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
      how: isSettled ? 'dragged' : !isMoving ? 'still' : away === 'here' ? 'dragged' : 'zoomed',
      isFresh: !asked.isMoved && !kept.hasMoved && !isSettled,
      room: roomNow
    })
    if (found) {
      kept.next = found.side
      if (found.wait !== undefined && !isMoving) {
        isPending = true
        asked.later(found.wait)
      }
      if (found.place) {
        boxes.push(found.place.box)
        made.room?.take(found.place.box)
        const from = { ...toScreen(asked, first), reach }
        const { font } = fontOf(found.side.isSmall)
        drawName(context, { name, font, from, place: found.place, tone: 1, isLarge: look.saysNext })
      }
    }
  }

  const marked = asked.marks?.(boxes, away) ?? []
  boxes.push(...marked)
  marked.forEach((box) => made.room?.take(box))
  if (isSettled) {
    return settled.boxes
  }
  const { layer } = asked
  const names: LayerName[] = []
  const before = new Map(kept.places)
  if (away === 'gone' || (away === 'going' && !isMoving)) {
    kept.places.clear()
    layer.show([], camera, asked.size, false)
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
        old &&
        (away === 'here'
          ? isInside(old.box, asked) && !marked.some((one) => touch(one, old.box))
          : isClear(asked, old.box, boxes))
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
      names.push({
        id: point.node.id,
        name: point.node.name,
        font,
        from: at,
        place,
        tone,
        isLarge: false
      })
      if (isPlacing && point === asked.next) {
        const { turn, apart } = place
        kept.said = point.node.id
        kept.next = {
          id: point.node.id,
          turn,
          apart,
          isSmall: false,
          at: camera.scale,
          since: -Infinity
        }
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
  layer.show(names, camera, asked.size, isMoving && away === 'here')
  const all = boxes.slice(written).map(({ x, y, halfWide }) => ({ x, y, half: halfWide }))
  kept.settled =
    isPlacing && !isMoving && !isPending ? { camera: { ...camera }, of, boxes: all } : null
  return all
}
