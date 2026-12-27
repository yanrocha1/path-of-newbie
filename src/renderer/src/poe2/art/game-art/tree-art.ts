import type { Poe2CompactTree } from '../../../../../shared/poe2/tree'

/** Which drawing goes on each point, made with the sheets by generate-game-art.py. */
export type TreeArt = {
  /** The icon and, for the special ones, the frame. */
  nodes: Readonly<Record<string, readonly [icon: string, frame?: string]>>
  /** Curved lines: two points and the circle's radius, negative on the other side. */
  bends: readonly (readonly [from: number, to: number, radius: number])[]
  /** The drawing behind a group of points, and the points that light it. */
  patterns: readonly (readonly [name: string, x: number, y: number, litBy: readonly number[]])[]
  /** Points the game shows only to who has the first ones. */
  locks: readonly (readonly [by: readonly number[], ids: readonly number[]])[]
}

/** The version the drawings are of. */
export const ART_VERSION = '1_0'

let asked: Promise<TreeArt> | null = null

export function loadTreeArt(): Promise<TreeArt> {
  asked ??= import('../../assets/game-art/tree-1_0.json').then(
    (read) => read.default as unknown as TreeArt
  )
  return asked
}

/** An older tree gets only the drawings of the points that are still the same one there. */
export function artForOlderTree(
  art: TreeArt,
  older: Poe2CompactTree,
  now: Poe2CompactTree
): TreeArt {
  const isSame = (id: string): boolean => {
    const [before, after] = [older.nodes[id], now.nodes[id]]
    return before !== undefined && before.kind === after?.kind && before.name === after.name
  }
  const isThere = (id: string): boolean => {
    const [before, after] = [older.nodes[id], now.nodes[id]]
    return (
      before !== undefined &&
      after !== undefined &&
      Math.hypot(before.x - after.x, before.y - after.y) < 5
    )
  }
  return {
    nodes: Object.fromEntries(Object.entries(art.nodes).filter(([id]) => isSame(id))),
    bends: art.bends.filter(([from, to]) => isThere(String(from)) && isThere(String(to))),
    patterns: [],
    locks: art.locks
  }
}
