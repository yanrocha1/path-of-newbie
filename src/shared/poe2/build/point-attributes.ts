import type { Poe2TreeAttributeOverrides, Poe2TreeSpec } from './build-types'

export const POINT_ATTRIBUTES = ['str', 'dex', 'int'] as const
export type PointAttribute = (typeof POINT_ATTRIBUTES)[number]

/** What one list of choices gives a point that lets one choose; null when it does not say. */
export const attributeOfPoint = (
  overrides: Poe2TreeAttributeOverrides | undefined,
  id: number
): PointAttribute | null => POINT_ATTRIBUTES.find((one) => overrides?.[one].includes(id)) ?? null

/** What the build chose at each point for who is in this stage: the stage's own choice and, where it
 *  has none, the one of the nearest stage that has. Of two as near, the earlier: that one came first. */
export function attributesAt(
  trees: readonly Pick<Poe2TreeSpec, 'attributeOverrides'>[],
  /** From 1, as the build names its trees. */
  treeIndex: number
): ReadonlyMap<number, PointAttribute> {
  const at = treeIndex - 1
  const found = new Map<number, PointAttribute>()
  const nearest = trees
    .map(({ attributeOverrides }, index) => ({ attributeOverrides, index }))
    .toSorted((a, b) => Math.abs(a.index - at) - Math.abs(b.index - at) || a.index - b.index)
  for (const { attributeOverrides } of nearest) {
    for (const one of POINT_ATTRIBUTES) {
      for (const id of attributeOverrides[one]) {
        found.set(id, found.get(id) ?? one)
      }
    }
  }
  return found
}

/** What the build chose for each point: at those the person has, in the stage they are in (`now`), and at
 *  the others in the one that is `shown`. The game does not tell what they chose themselves. */
export function attributesFor(
  trees: Parameters<typeof attributesAt>[0],
  { shown, now, taken }: { shown: number; now: number; taken: readonly number[] }
): ReadonlyMap<number, PointAttribute> {
  const had = new Set(taken)
  const held = [...attributesAt(trees, now)].filter(([id]) => had.has(id))
  return new Map([...attributesAt(trees, shown), ...held])
}

/** The same as the lists a tree has. */
export function asOverrides(
  chosen: ReadonlyMap<number, PointAttribute>
): Record<PointAttribute, readonly number[]> {
  const idsOf = (one: PointAttribute): number[] =>
    [...chosen].flatMap(([id, attribute]) => (attribute === one ? [id] : []))
  return { str: idsOf('str'), dex: idsOf('dex'), int: idsOf('int') }
}
