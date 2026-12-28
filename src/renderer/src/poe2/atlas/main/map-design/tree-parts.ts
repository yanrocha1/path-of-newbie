import { pointsUsed, type AtlasTree } from '../../../../../../shared/poe2/atlas'

/** A stretch of the main tree, from the start upwards. The data gives them no names. */
type TreePart = {
  readonly index: number
  readonly ids: readonly number[]
  readonly minY: number
  readonly maxY: number
}

const MOST_PARTS = 5
/** Fewer points than this do not make a part. */
const LEAST_POINTS = 6

type Row = { y: number; id: number }

/** The widest empty space that leaves enough points on both sides. */
function widestGap(rows: readonly Row[]): { at: number; gap: number } | null {
  let best: { at: number; gap: number } | null = null
  for (let at = LEAST_POINTS; at <= rows.length - LEAST_POINTS; at += 1) {
    const gap = Math.abs(rows[at]!.y - rows[at - 1]!.y)
    if (gap > (best?.gap ?? 0)) {
      best = { at, gap }
    }
  }
  return best
}

/** The tree cut where its rows are farthest apart; the part with the start comes first. */
function partsOf(tree: Pick<AtlasTree, 'nodes' | 'starts'>): readonly TreePart[] {
  const rows = Object.values(tree.nodes)
    .map(({ id, y }) => ({ id, y }))
    .sort((a, b) => b.y - a.y)
  if (rows.length === 0) {
    return []
  }
  const startY = tree.nodes[String(tree.starts[0])]?.y ?? rows[0]!.y
  if (Math.abs(startY - rows[0]!.y) > Math.abs(startY - rows.at(-1)!.y)) {
    rows.reverse()
  }
  const groups: (readonly Row[])[] = [rows]
  while (groups.length < MOST_PARTS) {
    const [cut] = groups
      .flatMap((group, index) => {
        const found = widestGap(group)
        return found ? [{ ...found, index }] : []
      })
      .sort((a, b) => b.gap - a.gap)
    if (!cut) {
      break
    }
    const group = groups[cut.index]!
    groups.splice(cut.index, 1, group.slice(0, cut.at), group.slice(cut.at))
  }
  return groups.map((group, index) => ({
    index,
    ids: group.map(({ id }) => id),
    minY: Math.min(...group.map(({ y }) => y)),
    maxY: Math.max(...group.map(({ y }) => y))
  }))
}

export type PartNow = TreePart & {
  /** Points still to place in it, without those the game gives. */
  readonly left: number
  readonly isHere: boolean
}

export function partsNow(
  tree: AtlasTree,
  placed: readonly number[],
  next: number | undefined
): readonly PartNow[] {
  const has = new Set(placed)
  const parts = partsOf(tree)
  const here = parts.find(({ ids }) => next !== undefined && ids.includes(next)) ?? parts.at(-1)
  return parts.map((part) => ({
    ...part,
    left: pointsUsed(
      tree,
      part.ids.filter((id) => !has.has(id))
    ),
    isHere: part === here
  }))
}
