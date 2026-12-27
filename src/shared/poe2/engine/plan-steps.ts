import type { Poe2BuildPlan, Poe2MeasuredPlan, Poe2OptimizedBuild } from './build-plan'
import type { Poe2MeasuredChange } from './upgrade-values'

/** One small part of a plan, to make after the ones before it. The numbers of `Poe2MeasuredPlan` are
 *  of the build with this step and all before it, against the build in the file: the person may stop
 *  at any step and still have lost nothing. */
export type Poe2PlanStep = Omit<Poe2MeasuredPlan, 'since' | 'short'> &
  Pick<
    Poe2OptimizedBuild,
    'pieces' | 'runes' | 'anoint' | 'supports' | 'nodesIn' | 'nodesOut' | 'nodesChanged'
  > & {
    /** Only what changes in this step. */
    readonly changes: Poe2BuildPlan
    /** Against the step before. `worse` is empty, except in a last step that gives back some of what
     *  the others had in excess of the file. */
    readonly since: Poe2MeasuredChange
  }
