import type {
  Poe2MeasuredPlan,
  Poe2OptimizedBuild,
  Poe2PlanNode,
  Poe2SupportValues,
  Poe2TreeModel
} from '../../../shared/poe2/engine'
import type { CraftChoice } from './build-optimizer-crafts'
import type { PieceChoice } from './build-optimizer-pieces'
import type { PlansPart } from './pob-engine-plan-values'

export type PlanContext = {
  readonly skills: readonly Poe2SupportValues[]
  readonly model: Poe2TreeModel | null
  readonly pieces: PieceChoice | null
  readonly crafts: CraftChoice
  readonly net: (plan: Poe2MeasuredPlan) => number
  readonly outOfTime: boolean
  /** What each change gives to the whole plan, in the order of the plan. */
  readonly shares: {
    readonly items: readonly number[]
    readonly runes: readonly number[]
    readonly anoint: number
    readonly supports: readonly number[]
    readonly tree: number
  }
}

/** The plan in names a person knows, instead of places in the file. */
export function describePlan(
  best: Poe2MeasuredPlan,
  { measured, minion }: PlansPart,
  { skills, model, pieces, crafts, net, outOfTime, shares }: PlanContext
): Poe2OptimizedBuild {
  const { plan } = best
  const nodes = new Map(model?.nodes.map((node) => [node.id, node]))
  const chosen = new Map(plan.attributes.map(({ id, attribute }) => [id, attribute]))
  const describe = (id: number): Poe2PlanNode => ({
    id,
    name: nodes.get(id)?.name ?? '',
    kind: nodes.get(id)?.kind ?? '',
    attribute: chosen.get(id) ?? null,
    mainSetOnly: plan.mainOnly.includes(id) || nodes.get(id)?.set === 'main'
  })
  const added = new Set(plan.add)
  return {
    ...best,
    measured,
    minion,
    pieces: pieces?.describe(plan, shares.items) ?? [],
    runes: crafts.describeRunes(plan, shares.runes),
    anoint: crafts.describeAnoint(plan, shares.anoint),
    candidates: pieces?.verdicts(plan, net) ?? [],
    supports: plan.supports.map(({ group, index, gemId }, at) => {
      const skill = skills.find((one) => one.group === group)
      return {
        group,
        skill: skill?.skill ?? '',
        out: skill?.worn.find((worn) => worn.index === index)?.name ?? null,
        in: skill?.supports.find((support) => support.gemId === gemId)?.name ?? '',
        share: shares.supports[at] ?? 0
      }
    }),
    nodesIn: plan.add.map(describe),
    nodesOut: plan.remove.map(describe),
    nodesChanged: plan.attributes.flatMap(({ id }) => (added.has(id) ? [] : [describe(id)])),
    treeShare: shares.tree,
    outOfTime
  }
}
