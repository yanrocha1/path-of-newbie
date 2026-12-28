type At = { readonly x: number; readonly y: number }
type Round = At & { readonly half: number }
/** `weight`: how much it matters that it stays in sight. */
export type Covered = Round & { readonly weight: number }

const GAP = 22
const EDGE = 12
const HIDES_ITS_POINT = 1000

const touches = (card: At, { width, height }: Box, { x, y, half }: Round): boolean =>
  Math.hypot(
    x - Math.max(card.x, Math.min(card.x + width, x)),
    y - Math.max(card.y, Math.min(card.y + height, y))
  ) < half

type Box = { readonly width: number; readonly height: number }

/** The corner of a card beside a point: inside the frame, off the point and over what matters least. */
export function placeCard(frame: Box, card: Box, of: Round, others: readonly Covered[]): At {
  const { width, height } = card
  const off = of.half + GAP
  const wanted: readonly At[] = [
    { x: of.x + off, y: of.y - height / 2 },
    { x: of.x - off - width, y: of.y - height / 2 },
    { x: of.x - width / 2, y: of.y + off },
    { x: of.x + off, y: of.y },
    { x: of.x - off - width, y: of.y },
    { x: of.x + off, y: of.y - height },
    { x: of.x - off - width, y: of.y - height },
    { x: of.x - width / 2, y: of.y - off - height }
  ]
  let best = { x: EDGE, y: EDGE, cost: Infinity }
  for (const one of wanted) {
    const x = Math.max(EDGE, Math.min(frame.width - width - EDGE, one.x))
    const y = Math.max(EDGE, Math.min(frame.height - height - EDGE, one.y))
    const cost =
      (touches({ x, y }, card, { ...of, half: of.half + 6 }) ? HIDES_ITS_POINT : 0) +
      others.reduce((sum, other) => sum + (touches({ x, y }, card, other) ? other.weight : 0), 0) +
      Math.hypot(x - one.x, y - one.y) / 200
    if (cost < best.cost) {
      best = { x, y, cost }
    }
  }
  return { x: best.x, y: best.y }
}
