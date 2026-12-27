import type { Poe2BuildPlan, Poe2TreeModel } from '../engine/build-plan'
import { UNCHANGED_PLAN } from '../engine/build-plan'
import { takePath, type TreeSearchOptions } from './tree-search'

type Numbers = Poe2TreeModel['before']

/** Points worth going for by themselves; what lies between them is only the way. */
const ENDS = new Set(['notable', 'keystone', 'socket'])

const jewelSocket = (slot: string): number | null => {
  const [, id] = /^Jewel (\d+)$/.exec(slot) ?? []
  return id === undefined ? null : Number(id)
}

/** What `whole` still changes after `done`, which is a part of it. */
export function planLeft(whole: Poe2BuildPlan, done: Poe2BuildPlan): Poe2BuildPlan {
  const left = <T>(all: readonly T[], some: readonly T[]): T[] => {
    const had = new Set(some.map((one) => JSON.stringify(one)))
    return all.filter((one) => !had.has(JSON.stringify(one)))
  }
  return {
    items: left(whole.items, done.items),
    runes: left(whole.runes, done.runes),
    anoint: done.anoint === null ? whole.anoint : null,
    supports: left(whole.supports, done.supports),
    gems: left(whole.gems, done.gems),
    add: left(whole.add, done.add),
    remove: left(whole.remove, done.remove),
    mainOnly: left(whole.mainOnly, done.mainOnly),
    attributes: left(whole.attributes, done.attributes)
  }
}

export const isUnchanged = (plan: Poe2BuildPlan): boolean =>
  JSON.stringify(planLeft(plan, UNCHANGED_PLAN)) === JSON.stringify(UNCHANGED_PLAN)

/** Some of a plan's changes, in the order it has them. What only makes sense with something else in
 *  the plan waits for it: a jewel for its socket, runes for the new piece they go in. */
function partOf(whole: Poe2BuildPlan, some: Partial<Poe2BuildPlan>): Poe2BuildPlan {
  const { add = [], remove = [], attributes = [], ...rest } = some
  const isIn = new Set(add)
  const added = new Set(whole.add)
  const rechosen = new Set(attributes.map(({ id }) => id))
  const wanted = rest.items ?? []
  const items = whole.items.filter((item) => {
    const socket = jewelSocket(item.slot)
    return socket !== null && added.has(socket) ? isIn.has(socket) : wanted.includes(item)
  })
  const worn = new Set(items.map(({ slot }) => slot))
  const newPieces = new Set(whole.items.map(({ slot }) => slot))
  return {
    items,
    runes: whole.runes.filter((rune) =>
      newPieces.has(rune.slot) ? worn.has(rune.slot) : rest.runes?.includes(rune)
    ),
    anoint: newPieces.has('Amulet') && !worn.has('Amulet') ? null : (rest.anoint ?? null),
    supports: whole.supports.filter((swap) => rest.supports?.includes(swap)),
    gems: whole.gems.filter((gem) => rest.gems?.includes(gem)),
    add: whole.add.filter((id) => isIn.has(id)),
    remove: whole.remove.filter((id) => remove.includes(id)),
    mainOnly: whole.mainOnly.filter((id) => isIn.has(id)),
    attributes: whole.attributes.filter(({ id }) => (added.has(id) ? isIn : rechosen).has(id))
  }
}

/** The way to each point worth going for, through the plan's own new points. */
function waysIn(
  model: Poe2TreeModel,
  done: Poe2BuildPlan,
  left: Poe2BuildPlan
): readonly (readonly number[])[] {
  const nodes = new Map(model.nodes.map((node) => [node.id, node]))
  const toAdd = new Set(left.add)
  const leaving = new Set([...done.remove, ...left.remove])
  const layer = [
    ...model.nodes.flatMap(({ id, taken }) => (taken && !leaving.has(id) ? [id] : [])),
    ...done.add
  ]
  const from = new Map<number, number | null>(layer.map((id) => [id, null]))
  const passed = new Set<number>()
  for (const id of layer) {
    for (const next of nodes.get(id)?.links ?? []) {
      if (toAdd.has(next) && !from.has(next)) {
        from.set(next, id)
        passed.add(id)
        layer.push(next)
      }
    }
  }
  return left.add
    .filter((id) => from.has(id) && (!passed.has(id) || ENDS.has(nodes.get(id)?.kind ?? '')))
    .map((end) => {
      const way: number[] = []
      for (let at: number | null = end; at !== null && toAdd.has(at); at = from.get(at) ?? null) {
        way.unshift(at)
      }
      return way
    })
}

/** Parts of the tree that fit in the points there are: a way in, and what it costs least to give back
 *  for it among what the plan gives back anyway. */
function treeParts(
  { model, before }: { readonly model: Poe2TreeModel; readonly before: Numbers },
  whole: Poe2BuildPlan,
  done: Poe2BuildPlan,
  options: Pick<TreeSearchOptions, 'goal' | 'sparePoints'>
): readonly Poe2BuildPlan[] {
  const left = planLeft(whole, done)
  const leaves = new Set(left.remove)
  const near = {
    ...model,
    before,
    nodes: model.nodes.map((node) => ({ ...node, free: leaves.has(node.id) }))
  }
  return waysIn(model, done, left).flatMap((way) => {
    const tree = takePath(near, done, way, options)
    const part = tree && partOf(whole, { ...done, add: tree.add, remove: tree.remove })
    // Points of one weapon set stay the ones the whole plan chose, or the person would pay twice.
    return part && tree.mainOnly.length <= part.mainOnly.length ? [part] : []
  })
}

/** Every plan one small change ahead of `done`, on the way to `whole`. */
export function nextParts(
  whole: Poe2BuildPlan,
  done: Poe2BuildPlan,
  tree: { readonly model: Poe2TreeModel; readonly before: Numbers } | null,
  options: Pick<TreeSearchOptions, 'goal' | 'sparePoints'>
): readonly Poe2BuildPlan[] {
  const left = planLeft(whole, done)
  const added = new Set(whole.add)
  // One by one they give next to nothing, and the person changes them all in the same place.
  const rechosen = left.attributes.filter(({ id }) => !added.has(id))
  const parts = [
    ...left.items.map((item) => ({ items: [...done.items, item] })),
    ...left.runes.map((rune) => ({ runes: [...done.runes, rune] })),
    ...(left.anoint === null ? [] : [{ anoint: left.anoint }]),
    ...left.supports.map((swap) => ({ supports: [...done.supports, swap] })),
    ...left.gems.map((gem) => ({ gems: [...done.gems, gem] })),
    ...(rechosen.length > 0 ? [{ attributes: [...done.attributes, ...rechosen] }] : [])
  ].map((more) => partOf(whole, { ...done, ...more }))
  const now = JSON.stringify(done)
  const all = [...parts, ...(tree ? treeParts(tree, whole, done, options) : [])]
  return [...new Map(all.map((part) => [JSON.stringify(part), part]))]
    .filter(([key]) => key !== now)
    .map(([, part]) => part)
}

/** How many things the person has to do. */
export const changesIn = (plan: Poe2BuildPlan): number =>
  plan.items.length +
  plan.runes.length +
  Number(plan.anoint !== null) +
  plan.supports.length +
  plan.gems.length +
  plan.add.length +
  plan.remove.length +
  plan.attributes.filter(({ id }) => !plan.add.includes(id)).length
