import type { Poe2BuildPlan, Poe2TreeModel, Poe2TreeModelNode } from '../engine/build-plan'

export type TreePlan = Pick<Poe2BuildPlan, 'add' | 'remove' | 'attributes' | 'mainOnly'>

export type TreeState = {
  readonly isIn: Uint8Array
  /** The attribute each attribute node gives. */
  readonly choice: Int8Array
  total: Float64Array
  used: number
}

export const copyState = (state: TreeState): TreeState => ({
  isIn: state.isIn.slice(),
  choice: state.choice.slice(),
  total: state.total.slice(),
  used: state.used
})

export type SetPoints = Readonly<Record<Poe2TreeModelNode['set'], number>>

export const countPoints = (sets: readonly Poe2TreeModelNode['set'][]): SetPoints => ({
  both: sets.filter((set) => set === 'both').length,
  main: sets.filter((set) => set === 'main').length,
  other: sets.filter((set) => set === 'other').length
})

/** What a tree costs: a weapon set point is spent once for a node in each set. */
export function pointsSpent({ nodes }: Poe2TreeModel, plan: TreePlan): number {
  const [added, removed, mainOnly] = [plan.add, plan.remove, plan.mainOnly].map(
    (ids) => new Set(ids)
  )
  const { both, main, other } = countPoints(
    nodes.flatMap(({ id, taken, set }) => {
      const isIn = taken ? !removed.has(id) : added.has(id)
      return isIn ? [mainOnly.has(id) ? 'main' : set] : []
    })
  )
  return both + Math.max(main, other)
}
