import type { Poe2PlanStep } from '../../../shared/poe2/engine'
import type { Poe2CompactTree } from '../../../shared/poe2/tree'

/** The tree of the saved build, to know what holds the way to what. */
export type PlanTree = {
  readonly nodes: Poe2CompactTree['nodes']
  readonly taken: readonly number[]
}

/** The points nothing links to the beginning of the class. */
function looseIn(nodes: PlanTree['nodes'], taken: ReadonlySet<number>): readonly number[] {
  const held = new Set([...taken].filter((id) => nodes[String(id)]?.kind === 'class-start'))
  for (const id of held) {
    for (const next of nodes[String(id)]?.edges ?? []) {
      if (taken.has(next)) {
        held.add(next)
      }
    }
  }
  return [...taken].filter((id) => !held.has(id) && !nodes[String(id)]?.ascendancy)
}

/** The steps taken one after another: how many points each prefix spends, and those left without a way.
 *  Null when a step gives back what is not there, or takes what already is. */
export function walkOf(
  steps: readonly Poe2PlanStep[],
  { nodes, taken }: PlanTree
): { readonly spent: readonly number[]; readonly loose: readonly number[] } | null {
  const now = new Set(taken)
  const spent: number[] = []
  const loose = new Set<number>()
  for (const { changes } of steps) {
    if (!changes.remove.every((id) => now.delete(id)) || changes.add.some((id) => now.has(id))) {
      return null
    }
    changes.add.forEach((id) => now.add(id))
    if (!changes.attributes.every(({ id }) => now.has(id))) {
      return null
    }
    spent.push(now.size - taken.length)
    looseIn(nodes, now).forEach((id) => loose.add(id))
  }
  return { spent, loose: [...loose] }
}
