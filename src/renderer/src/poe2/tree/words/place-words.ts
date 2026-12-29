import type { Under, WordBox, WordRoom } from './word-room'

/** From the edge of the point to its name, nearest first. */
const APART = [7, 13, 22, 34, 48, 64, 82] as const
/** Beginning at its right, and going from there to both sides. */
const turnsIn = (all: number) =>
  Array.from({ length: all }, (_, at) => {
    const turn = ((at % 2 ? -1 : 1) * Math.ceil(at / 2) * Math.PI * 2) / all
    return { x: Math.cos(turn), y: Math.sin(turn), cost: (at * 9.6) / all }
  })
const AROUND = turnsIn(16)
const CLOSE_AROUND = turnsIn(40)
/** Where the eye reads a name as that of its point: 10 to 14 pixels to the letters. */
export const CLOSE = [7, 9, 11] as const
const ON_REST = 40
const ON_OWN = 400
/** For each of the cells of a point it would hide. */
const ON_POINT = 30

/** Where the thin line from a point to its name goes. */
export function threadOf(
  from: { x: number; y: number; reach: number },
  box: WordBox
): { x1: number; y1: number; x2: number; y2: number } {
  const x2 = Math.max(box.x - box.halfWide, Math.min(from.x, box.x + box.halfWide))
  const y2 = Math.max(box.y - box.halfTall + 2, Math.min(from.y, box.y + box.halfTall - 2))
  const start = (from.reach + 2) / Math.max(1, Math.hypot(x2 - from.x, y2 - from.y))
  return { x1: from.x + (x2 - from.x) * start, y1: from.y + (y2 - from.y) * start, x2, y2 }
}

/** How often it would cross something: a line over another point leads to the wrong one. */
function crossed(
  room: WordRoom,
  from: { x: number; y: number; reach: number },
  box: WordBox
): Under {
  const { x1, y1, x2, y2 } = threadOf(from, box)
  const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 4)
  const all = { own: 0, rest: 0, points: 0 }
  // Its first pixels are still on the edge of its own point.
  for (let step = 2; step < steps; step += 1) {
    const [x, y] = [x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps]
    const under = room.under({ x, y, halfWide: 1, halfTall: 1 })
    all.own += under?.own ?? 1
    all.rest += under?.rest ?? 1
  }
  return all
}

export type Placed = {
  box: WordBox
  apart: number
  /** The way from the point to it. */
  turn: { x: number; y: number }
}

/** What a name may lie over: nothing, a faint line, or whatever hides least. */
export type Over = 'nothing' | 'lines' | 'anything'

/** On one side of a point, its nearest edge or corner as far from it as asked. */
export function boxOnSide(
  { x, y, reach }: { x: number; y: number; reach: number },
  turn: { x: number; y: number },
  apart: number,
  { wide, tall }: { wide: number; tall: number }
): WordBox {
  const wanted = reach + apart
  let [near, far] = [0, wanted + Math.hypot(wide, tall)]
  for (let time = 0; time < 12; time += 1) {
    const middle = (near + far) / 2
    const left = Math.hypot(
      Math.max(0, Math.abs(turn.x) * middle - wide),
      Math.max(0, Math.abs(turn.y) * middle - tall)
    )
    if (left < wanted) {
      near = middle
    } else {
      far = middle
    }
  }
  return { x: x + turn.x * far, y: y + turn.y * far, halfWide: wide, halfTall: tall }
}

/** The nearest place beside a point, or null where there is none. */
export function placeBeside(
  room: WordRoom,
  point: { x: number; y: number; reach: number },
  half: { wide: number; tall: number },
  over: Over,
  /** Only as near as a name should be, on any of its sides and over no road of the person. */
  isClose = false
): Placed | null {
  const { x, y, reach } = point
  const isStrict = over === 'nothing'
  // The next one has a large name: rather over a faint line than away from its point.
  const far = isStrict ? 1 : 2.5
  let best: Placed | null = null
  let least = Infinity
  for (const apart of isClose ? CLOSE : APART) {
    if (apart * far > least) {
      break
    }
    for (const turn of isClose ? CLOSE_AROUND : AROUND) {
      const box = isStrict
        ? {
            x: x + turn.x * (reach + apart + half.wide),
            y: y + turn.y * (reach + apart + half.tall),
            halfWide: half.wide,
            halfTall: half.tall
          }
        : boxOnSide(point, turn, apart, half)
      const under = room.under(box)
      if (
        !under ||
        (over !== 'anything' && under.points > 0) ||
        (isStrict && under.own + under.rest > 0) ||
        (isClose && under.own > 0)
      ) {
        continue
      }
      const thread = crossed(room, point, box)
      if (isStrict && thread.own > 0) {
        continue
      }
      const cost =
        apart * far +
        Math.min(24, thread.rest * 3) +
        turn.cost +
        (under.own && ON_OWN) +
        (under.rest && ON_REST) +
        under.points * ON_POINT
      if (cost < least) {
        best = { box, apart, turn }
        least = cost
      }
    }
  }
  return best
}
