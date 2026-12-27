import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { effectOf, POINT_GROUPS, type PointGroup } from './point-group'
import type { TreePoint } from './tree-scene'

/** Keystones change the rules of the character, so they are a kind of their own, before the others. */
export type PointKind = 'keystones' | PointGroup

export type MainPoint = {
  readonly point: TreePoint
  /** The stage before this one does not have it. */
  readonly isNew: boolean
}

export type MainGroup = { readonly kind: PointKind; readonly points: readonly MainPoint[] }

export type MainPoints = {
  /** Only those the build has. */
  readonly groups: readonly MainGroup[]
  readonly newCount: number
  /** Few enough that a mark on each one helps. */
  readonly marksNew: boolean
}

type Placed = MainPoint & { readonly kind: PointKind; readonly weight: number }

/** The most important of a group first: new in this stage, of the ascendancy, and with more lines
 *  about the group. */
const byImportance = (a: Placed, b: Placed): number =>
  Number(b.isNew) - Number(a.isNew) ||
  Number(Boolean(b.point.node.ascendancy)) - Number(Boolean(a.point.node.ascendancy)) ||
  b.weight - a.weight ||
  a.point.node.name.localeCompare(b.point.node.name)

/** The named points by what they are for. `english` is the tree as the game's data has it. */
export function mainPointsOf(
  named: readonly TreePoint[],
  english: Poe2CompactTree,
  before: ReadonlySet<number> | null
): MainPoints {
  const placed = named
    .map((point): Placed => {
      const { id, kind } = point.node
      const { group, weight } = effectOf(english.nodes[String(id)] ?? { stats: [] })
      return {
        point,
        kind: kind === 'keystone' ? 'keystones' : group,
        weight,
        isNew: before !== null && !before.has(id)
      }
    })
    .sort(byImportance)
  const kinds: readonly PointKind[] = ['keystones', ...POINT_GROUPS]
  const newCount = placed.filter(({ isNew }) => isNew).length
  return {
    groups: kinds
      .map((kind) => ({ kind, points: placed.filter((point) => point.kind === kind) }))
      .filter(({ points }) => points.length > 0),
    newCount,
    marksNew: newCount * 2 < placed.length
  }
}
