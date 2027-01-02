import type { AtlasNode, AtlasTree } from '../../../../shared/poe2/atlas'
import {
  MOST_ATLAS_POINTS,
  type PanelAtlas,
  type PanelAtlasPoint
} from '../../../../shared/poe2/windows/panel-report'
import type { MainAtlas } from '../atlas/main/use-main-atlas'

const KEPT = 60

/** The points nearest to the next one: the whole tree never leaves the app. */
function nearest({ nodes }: AtlasTree, { x, y }: AtlasNode): readonly AtlasNode[] {
  const far = (one: AtlasNode): number => Math.hypot(one.x - x, one.y - y)
  return Object.values(nodes)
    .toSorted((a, b) => far(a) - far(b))
    .slice(0, Math.min(KEPT, MOST_ATLAS_POINTS))
}

export function atlasNear(
  atlas: Pick<MainAtlas, 'tree' | 'next' | 'left' | 'placed' | 'numbers'>,
  words: {
    readonly pointTitle: (node: AtlasNode, number?: number) => string
    readonly effectLines: (node: AtlasNode) => readonly string[]
  }
): PanelAtlas | null {
  const { tree, next, left, placed, numbers } = atlas
  if (!next) {
    return null
  }
  const points = nearest(tree, next).map((node): PanelAtlasPoint => {
    const { id, x, y, point, icon } = node
    return {
      id,
      x: Math.round(x),
      y: Math.round(y),
      point,
      name: words.pointTitle(node, numbers.get(id)),
      stats: words.effectLines(node),
      edges: node.edges,
      icon: icon ?? null
    }
  })
  const here = new Set(points.map(({ id }) => id))
  return {
    name: words.pointTitle(next, numbers.get(next.id)),
    line: words.effectLines(next)[0] ?? null,
    next: next.id,
    left: left.length,
    language: tree.language,
    points,
    placed: placed.filter((id) => here.has(id)),
    ahead: left.flatMap((id) => {
      const n = numbers.get(id)
      return here.has(id) && n !== undefined ? [{ id, n }] : []
    })
  }
}
