import type {
  Poe2BuildPlan,
  Poe2MeasuredChange,
  Poe2MeasuredPlan,
  Poe2PlanPiece,
  Poe2TreeModel
} from '../../../shared/poe2/engine'
import { CHANGE_COST, losesNothing, pointsSpent } from '../../../shared/poe2/upgrades'

/** Each gem to buy has to give this much to the whole build. */
const SUPPORT_COST = 0.005
/** So does each piece, which takes a trade and new runes. */
const PIECE_COST = 0.01
export const RUNE_COST = 0.003
export const ANOINT_COST = 0.005

export type MeasurePlans = (
  plans: readonly Poe2BuildPlan[]
) => Promise<readonly (Poe2MeasuredPlan | null)[]>

/** What a plan is worth after the pieces and gems to get and the points to give back. */
export function netWorth(
  one: Poe2MeasuredPlan,
  worth: (change: Poe2MeasuredChange) => number
): number {
  const { items, runes, anoint, supports, add, remove, attributes } = one.plan
  const added = new Set(add)
  const rechosen = attributes.filter(({ id }) => !added.has(id)).length
  const toGet =
    PIECE_COST * items.length +
    RUNE_COST * runes.length +
    (anoint === null ? 0 : ANOINT_COST) +
    SUPPORT_COST * supports.length
  return worth(one) - toGet - CHANGE_COST * (remove.length + rechosen)
}

/** The plan with the tree of today, and so without jewels in sockets it does not have yet. */
export const withoutTree = (plan: Poe2BuildPlan): Poe2BuildPlan => ({
  ...withItems(
    plan,
    plan.items.filter((piece) => !plan.add.some((id) => isIn(piece, id)))
  ),
  add: [],
  remove: [],
  mainOnly: [],
  attributes: []
})

const isIn = ({ slot }: Poe2PlanPiece, socket: number): boolean => slot === `Jewel ${socket}`

/** Nodes that come in or go out side by side, since half a path is worth nothing. */
function together(ids: readonly number[], model: Poe2TreeModel): readonly (readonly number[])[] {
  const links = new Map(model.nodes.map(({ id, links: near }) => [id, near]))
  const left = new Set(ids)
  return ids.flatMap((first) => {
    if (!left.delete(first)) {
      return []
    }
    const group = [first]
    for (const id of group) {
      group.push(...(links.get(id) ?? []).filter((near) => left.delete(near)))
    }
    return [group]
  })
}

/** Other pieces on. The runes chosen for what they replace go away with it. */
export function withItems(plan: Poe2BuildPlan, items: Poe2BuildPlan['items']): Poe2BuildPlan {
  const wornIn = (list: Poe2BuildPlan['items'], slot: string): string | undefined =>
    list.find((one) => one.slot === slot)?.raw
  const stays = (slot: string): boolean => wornIn(plan.items, slot) === wornIn(items, slot)
  return {
    ...plan,
    items,
    runes: plan.runes.filter(({ slot }) => stays(slot)),
    anoint: stays('Amulet') ? plan.anoint : null
  }
}

/** Every plan with one change less. */
function smallerPlans(plan: Poe2BuildPlan, model: Poe2TreeModel | null): readonly Poe2BuildPlan[] {
  const without = <T>(list: readonly T[], gone: readonly T[]): T[] =>
    list.filter((one) => !gone.includes(one))
  const added = new Set(plan.add)
  const kept = model ? together(plan.remove, model) : []
  return [
    ...plan.items.map((piece) => withItems(plan, without(plan.items, [piece]))),
    ...plan.runes.map((rune) => ({ ...plan, runes: without(plan.runes, [rune]) })),
    ...(plan.anoint === null ? [] : [{ ...plan, anoint: null }]),
    ...plan.supports.map((swap) => ({ ...plan, supports: without(plan.supports, [swap]) })),
    ...plan.attributes
      .filter(({ id }) => !added.has(id))
      .map((one) => ({ ...plan, attributes: without(plan.attributes, [one]) })),
    ...(model ? together(plan.add, model) : []).flatMap((path) => {
      const add = without(plan.add, path)
      // A jewel leaves with the socket that only this path reaches.
      const items = plan.items.filter((piece) => !path.some((id) => isIn(piece, id)))
      const attributes = plan.attributes.filter(({ id }) => !path.includes(id))
      const mainOnly = without(plan.mainOnly, path)
      const smaller = { ...plan, items, add, attributes, mainOnly }
      return [
        ...kept
          .map((branch) => ({ ...smaller, remove: without(plan.remove, branch) }))
          .filter((one) => model && pointsSpent(model, one) <= pointsSpent(model, plan)),
        smaller
      ]
    })
  ]
}

/** Takes out, one by one, every change that does not pay for itself. */
export async function prune(
  best: Poe2MeasuredPlan,
  model: Poe2TreeModel | null,
  measure: MeasurePlans,
  worth: (change: Poe2MeasuredChange) => number
): Promise<Poe2MeasuredPlan> {
  let current = best
  for (;;) {
    const smaller = smallerPlans(current.plan, model)
    const results = smaller.length > 0 ? await measure(smaller) : []
    let next = current
    for (const one of results) {
      if (one && losesNothing(one) && netWorth(one, worth) >= netWorth(next, worth)) {
        next = one
      }
    }
    if (next === current) {
      return current
    }
    current = next
  }
}
