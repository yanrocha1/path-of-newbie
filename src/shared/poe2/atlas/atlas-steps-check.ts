import { connectedPoints, pointsUsed } from './atlas-paths'
import type { AtlasGraph, AtlasStep } from './atlas-types'

export type AtlasStepsProblem = {
  readonly code:
    | 'empty'
    | 'unknown-points'
    | 'repeated-points'
    | 'not-connected'
    | 'too-many-points'
  readonly points: readonly number[]
}

/** The point exists and, when the step chooses an option, the point has it. */
export function isKnownOption(tree: AtlasGraph, { point, option }: AtlasStep): boolean {
  const node = tree.nodes[String(point)]
  return (
    node !== undefined && (option === undefined || node.options.some(({ id }) => id === option))
  )
}

/** Points or options the tree does not have, and points written twice. */
export function stepsUnknownOrRepeated(
  tree: AtlasGraph,
  steps: readonly AtlasStep[]
): AtlasStepsProblem | null {
  const unknown = steps.filter((step) => !isKnownOption(tree, step)).map(({ point }) => point)
  if (unknown.length > 0) {
    return { code: 'unknown-points', points: unknown }
  }
  const seen = new Set<number>()
  const repeated = steps.map(({ point }) => point).filter((id) => seen.size === seen.add(id).size)
  return repeated.length > 0 ? { code: 'repeated-points', points: repeated } : null
}

/** What keeps the steps from being placed one after the other, on top of the points in `before`. */
export function stepsProblem(
  tree: AtlasGraph,
  steps: readonly AtlasStep[],
  before: readonly number[]
): AtlasStepsProblem | null {
  if (steps.length === 0) {
    return { code: 'empty', points: [] }
  }
  const wrong = stepsUnknownOrRepeated(tree, steps)
  if (wrong) {
    return wrong
  }
  const reached = new Set([...tree.starts, ...connectedPoints(tree, before)])
  for (const { point } of steps) {
    if (!reached.has(point)) {
      if (!tree.nodes[String(point)]?.edges.some((next) => reached.has(next))) {
        return { code: 'not-connected', points: [point] }
      }
      reached.add(point)
    }
  }
  const over = pointsUsed(tree, [...before, ...steps.map(({ point }) => point)]) - tree.points
  return over > 0
    ? { code: 'too-many-points', points: steps.slice(-over).map((s) => s.point) }
    : null
}
