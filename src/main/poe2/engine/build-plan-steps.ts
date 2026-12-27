import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2MeasuredPlan,
  type Poe2OptimizedBuild,
  type Poe2OptimizeOptions,
  type Poe2PlanStep
} from '../../../shared/poe2/engine'
import {
  isUnchanged,
  changesIn,
  losesNothing,
  nextParts,
  planLeft,
  worthOf
} from '../../../shared/poe2/upgrades'
import { shortBy } from './build-optimizer-margins'
import { netWorth } from './build-optimizer-prune'
import { measurePlans, numbersWith, treeModel, type SendToEngine } from './pob-engine-readings'

type Ahead = Poe2MeasuredPlan & { readonly since: NonNullable<Poe2MeasuredPlan['since']> }

/** A plan in small steps, the one that gives most first. PoB2 measures each one on top of those
 *  before it: none makes the build worse than in the file, and what only works together stays
 *  together. What is left at the end and gives nothing over the last step is not a step. */
export async function planInSteps(
  send: SendToEngine,
  built: Poe2OptimizedBuild,
  { goal, sparePoints = 0 }: Pick<Poe2OptimizeOptions, 'goal' | 'sparePoints'>
): Promise<readonly Poe2PlanStep[]> {
  const { plan: whole, minion } = built
  const model =
    whole.add.length + whole.remove.length > 0 ? await treeModel(UNCHANGED_PLAN)(send) : null
  const measure = async (
    plans: readonly Poe2BuildPlan[],
    base: Poe2BuildPlan
  ): Promise<readonly Ahead[]> =>
    ((await measurePlans(send, plans, { base }))?.plans ?? []).flatMap((one) =>
      one?.since ? [{ ...one, since: one.since }] : []
    )

  const steps: Poe2PlanStep[] = []
  let done: Poe2BuildPlan = UNCHANGED_PLAN
  while (!isUnchanged(planLeft(whole, done))) {
    const from = done
    /** What it gives over the step before, after what it takes to do it. */
    const net = (one: Ahead): number =>
      netWorth({ ...one, plan: planLeft(one.plan, from) }, () =>
        worthOf(one.since.gain, goal, minion)
      )
    const stands = (one: Ahead): boolean =>
      losesNothing(one) && losesNothing(one.since) && net(one) > 0
    const next = await nextStep(from, net, stands)
    if (!next) {
      return steps
    }
    const { since, short: _short, ...reached } = next
    const { short: _sinceShort, ...change } = since
    steps.push({ ...reached, ...namesOf(built, planLeft(next.plan, from)), since: change })
    done = next.plan
  }
  return steps

  /** The best change that stands by itself or, when none does, the best one with what it needs. */
  async function nextStep(
    from: Poe2BuildPlan,
    net: (one: Ahead) => number,
    stands: (one: Ahead) => boolean
  ): Promise<Ahead | null> {
    let current = from
    for (;;) {
      const before = await numbersWith(current)(send)
      const parts = nextParts(whole, current, model && { model, before }, { goal, sparePoints })
      const found = await measure(parts, from)
      const best = found.filter(stands).toSorted((a, b) => net(b) - net(a))[0]
      if (best) {
        return smallestIn(best, found.filter(stands))
      }
      const promise = (one: Ahead): number =>
        net(one) - shortBy(one, before) - shortBy({ ...one, ...one.since }, before)
      const closest = found.toSorted((a, b) => promise(b) - promise(a))[0]
      if (!closest || isUnchanged(planLeft(whole, closest.plan))) {
        const [rest] = await measure([whole], from)
        return rest && losesNothing(rest) && net(rest) > 0 ? rest : null
      }
      current = closest.plan
    }
  }
}

/** A part of the best change that already stands comes first: the rest is a step of its own. */
function smallestIn(best: Ahead, others: readonly Ahead[]): Ahead {
  const inside = others.filter(
    ({ plan }) => plan !== best.plan && isUnchanged(planLeft(plan, best.plan))
  )
  return inside.toSorted((a, b) => changesIn(a.plan) - changesIn(b.plan))[0] ?? best
}

/** The names of some of the changes, as the whole plan has them. */
function namesOf(
  built: Poe2OptimizedBuild,
  changes: Poe2BuildPlan
): Pick<
  Poe2PlanStep,
  'changes' | 'pieces' | 'runes' | 'anoint' | 'supports' | 'nodesIn' | 'nodesOut' | 'nodesChanged'
> {
  const isIn = <T>(list: readonly T[], one: T): boolean =>
    list.some((other) => JSON.stringify(other) === JSON.stringify(one))
  const rechosen = changes.attributes.map(({ id }) => id)
  return {
    changes,
    pieces: built.pieces.filter(({ slot }) => changes.items.some((item) => item.slot === slot)),
    runes: built.runes.filter(({ slot, socket }) =>
      changes.runes.some((rune) => rune.slot === slot && rune.socket === socket)
    ),
    anoint: changes.anoint === null ? null : built.anoint,
    supports: built.supports.filter((_, at) => isIn(changes.supports, built.plan.supports[at])),
    nodesIn: built.nodesIn.filter(({ id }) => changes.add.includes(id)),
    nodesOut: built.nodesOut.filter(({ id }) => changes.remove.includes(id)),
    nodesChanged: built.nodesChanged.filter(({ id }) => rechosen.includes(id))
  }
}
