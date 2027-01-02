import { setImmediate as nextTurn } from 'node:timers/promises'
import type {
  Poe2BuildPlan,
  Poe2MeasuredChange,
  Poe2MeasuredPlan,
  Poe2OptimizedBuild,
  Poe2OptimizeOptions,
  Poe2SupportValues,
  Poe2TreeModel
} from '../../../shared/poe2/engine'
import { UNCHANGED_PLAN } from '../../../shared/poe2/engine'
import {
  losesNothing,
  setsNear,
  setsWithPairs,
  supportPool,
  worthOf,
  type SupportPool,
  type SupportSet
} from '../../../shared/poe2/upgrades'
import { CraftChoice } from './build-optimizer-crafts'
import { PieceChoice } from './build-optimizer-pieces'
import { netWorth, prune, withItems, withoutTree, type MeasurePlans } from './build-optimizer-prune'
import { describePlan } from './build-optimizer-report'
import { TreeChoice, WORTH_ANOTHER_ROUND } from './build-optimizer-tree'
import { measurePlans, numbersWith, supportValues, type SendToEngine } from './pob-engine-readings'

const MOST_ROUNDS = 4
const MOST_UNSTUCK = 2
/** While choosing, each support to buy has to give this much to its own skill. */
const SUPPORT_COST = 0.01
const MOST_TREE_READS = 8
const PIECES_TO_MEND = 2
const WORTH_MENDING = 0.01
/** How far behind another anointment may be and still deserve a last look at its tree. */
const WORTH_SWAPPING = 0.03
const EXTRA_SECONDS = 60

class OutOfTime extends Error {}

/** The best pieces, supports and passives together, for the build in view. Every number comes from PoB2;
 *  the sums in between only choose what to ask it. Null when the engine cannot measure the build. */
export async function optimizeBuild(
  ask: SendToEngine,
  options: Poe2OptimizeOptions,
  now: () => number = () => performance.now()
): Promise<Poe2OptimizedBuild | null> {
  const { goal, lineage = false, openSockets = [], extraSeconds = EXTRA_SECONDS } = options

  let deadline = Infinity
  const checkTime = (): void => {
    if (now() >= deadline) {
      throw new OutOfTime()
    }
  }
  const send: SendToEngine = async (body) => {
    checkTime()
    return ask(body)
  }
  const pause = async (): Promise<void> => {
    await nextTurn()
    checkTime()
  }
  const measure = (plans: readonly Poe2BuildPlan[], group?: number) =>
    measurePlans(send, plans, { group })

  const start = await measure([UNCHANGED_PLAN])
  const today = start?.plans[0]
  if (!start || !today) {
    return null
  }
  const worth = (change: Poe2MeasuredChange): number => worthOf(change.gain, goal, start.minion)
  const net = (plan: Poe2MeasuredPlan): number => netWorth(plan, worth)
  const measured = new Map<string, Poe2MeasuredPlan | null>()
  const measureWhole: MeasurePlans = async (plans) => {
    const keys = plans.map((plan) => JSON.stringify(plan))
    const fresh = plans.filter((_, at) => !measured.has(keys[at]) && keys.indexOf(keys[at]) === at)
    const results = fresh.length > 0 ? await measure(fresh) : null
    fresh.forEach((plan, at) => measured.set(JSON.stringify(plan), results?.plans[at] ?? null))
    return keys.map((key) => measured.get(key) ?? null)
  }
  let best: Poe2MeasuredPlan = today
  /** Only what PoB2 measured whole, and loses nothing against the file, replaces the best. */
  const accept = (plans: readonly (Poe2MeasuredPlan | null)[]): void => {
    for (const plan of plans) {
      if (plan && losesNothing(plan) && net(plan) > net(best)) {
        best = plan
      }
    }
  }

  const skills: {
    readonly values: Poe2SupportValues
    readonly pool: SupportPool
    /** Without damage of its own, it is worth what it changes in the build. */
    readonly whole: boolean
  }[] = []
  for (const group of [...start.counted, ...start.helpers]) {
    const whole = !start.counted.includes(group)
    const values = await supportValues(group, whole)(send)
    if (values) {
      const openSocket = openSockets.includes(group)
      const pool = supportPool(values, { goal, lineage, openSocket })
      if (!whole || pool.gemIds.length > 0) {
        skills.push({ values, pool, whole })
      }
    }
  }

  const chooseSupports = async ({ group, ...pool }: SupportPool, whole: boolean): Promise<void> => {
    const { plan } = best
    const others = plan.supports.filter((swap) => swap.group !== group)
    let set: SupportSet = plan.supports.filter((swap) => swap.group === group)
    let value = -Infinity
    const tryAll = async (sets: readonly SupportSet[]): Promise<boolean> => {
      const plans = sets.map((supports) => ({ ...plan, supports: [...others, ...supports] }))
      const results = plans.length > 0 ? await measure(plans, whole ? undefined : group) : null
      let better = false
      results?.plans.forEach((one, at) => {
        const now = one && losesNothing(one) ? worth(one) - SUPPORT_COST * sets[at].length : -1
        if (now > value + 1e-6) {
          value = now
          set = sets[at]
          better = true
        }
      })
      return better
    }
    await tryAll([set])
    const climb = async (): Promise<void> => {
      while (await tryAll(setsNear({ group, ...pool }, set))) {
        // Each pass starts from the set the last one chose.
      }
    }
    await climb()
    if (await tryAll(setsWithPairs({ group, ...pool }, set))) {
      await climb()
    }
    accept(await measureWhole([{ ...plan, supports: [...others, ...set] }]))
  }

  const trees = new TreeChoice(send, options, { measure: measureWhole, net, accept, pause })
  let model: Poe2TreeModel | null = null

  const pieces = await PieceChoice.read(send, options)
  /** Better pieces that take away what the build needs. */
  let toMend: readonly Poe2BuildPlan['items'][] = []
  const choosePieces = async (): Promise<void> => {
    if (pieces) {
      const found = await pieces.choose(best, { measure: measureWhole, net })
      accept([found.best])
      toMend = found.refused
        .filter((one) => net(one) > net(best) + WORTH_MENDING)
        .slice(0, PIECES_TO_MEND)
        .map(({ plan }) => plan.items)
    }
  }

  const crafts = await CraftChoice.read(send, options, start.minion)
  const chooseCrafts = async (): Promise<void> =>
    accept([await crafts.choose(best, { measure: measureWhole, net })])

  const chooseTree = async (): Promise<void> => {
    const { plan: from } = best
    model = await trees.read(from)
    if (!model) {
      return
    }
    await trees.climb(from, model, MOST_TREE_READS)
    for (const items of toMend) {
      const plan = withItems(from, items)
      const before = await numbersWith(plan)(send)
      await trees.climb(plan, { ...model, before }, 2)
    }
    if (!pieces?.hasFarPlaces) {
      return
    }
    const before = best
    const openSocket = await trees.socketOpener(before.plan)
    const far = await pieces.inClosedSockets(before, openSocket, { measure: measureWhole, net })
    accept(far)
    const around = best === before ? openSocket : await trees.socketOpener(best.plan)
    const measured = await measureWhole(pieces.withOpeners(best, around))
    const openers = measured.flatMap((one) => (one ? [one.plan] : []))
    for (const start of [...far.map((one) => one.plan), ...openers]) {
      const found = await trees.climb(start, await trees.read(start), 3)
      if (found && openers.includes(start)) {
        pieces.noteOpener(found, net)
      }
    }
  }

  const improve = async (): Promise<void> => {
    for (let round = 0; round < MOST_ROUNDS; round += 1) {
      const before = net(best)
      await choosePieces()
      for (const { pool, whole } of skills) {
        await chooseSupports(pool, whole)
      }
      await chooseCrafts()
      if (!trees.hasSearched(best.plan)) {
        await chooseTree()
      }
      if (net(best) - before < WORTH_ANOTHER_ROUND) {
        return
      }
    }
  }

  /** Each choice above fits the others as they were, and can get stuck with them. */
  const unstick = async (): Promise<void> => {
    await trees.swap(best)
    const around = await trees.read(best.plan)
    for (const plan of await crafts.otherAnoints(best, { measure: measureWhole, net })) {
      const before = await numbersWith(plan)(send)
      const found = around && (await trees.climb(plan, { ...around, before }, 1))
      if (found && losesNothing(found) && net(found) > net(best) - WORTH_SWAPPING) {
        await trees.swap(found)
      }
    }
  }

  await improve()
  deadline = now() + extraSeconds * 1000
  let outOfTime = false
  try {
    for (let times = 0; times < MOST_UNSTUCK; times += 1) {
      const before = net(best)
      await unstick()
      if (net(best) - before < WORTH_ANOTHER_ROUND) {
        break
      }
      await improve()
    }
  } catch (error) {
    if (!(error instanceof OutOfTime)) {
      throw error
    }
    outOfTime = true
  }
  deadline = Infinity
  best = await prune(best, model, measureWhole, worth)
  await crafts.readFor(best.plan)
  const { plan } = best
  const without = await measureWhole([
    { ...plan, anoint: null },
    ...plan.items.map((piece) =>
      withItems(
        plan,
        plan.items.filter((one) => one !== piece)
      )
    ),
    ...plan.runes.map((rune) => ({ ...plan, runes: plan.runes.filter((one) => one !== rune) })),
    ...plan.supports.map((swap) => ({
      ...plan,
      supports: plan.supports.filter((one) => one !== swap)
    })),
    withoutTree(plan)
  ])
  const [anoint, ...shares] = without.map((one) => (one ? Math.expm1(worth(best) - worth(one)) : 0))
  const upTo = plan.items.length + plan.runes.length
  return describePlan(best, start, {
    skills: skills.map(({ values }) => values),
    model,
    pieces,
    crafts,
    net,
    outOfTime,
    shares: {
      anoint,
      items: shares.slice(0, plan.items.length),
      runes: shares.slice(plan.items.length, upTo),
      supports: shares.slice(upTo, -1),
      tree: shares.at(-1) ?? 0
    }
  })
}
