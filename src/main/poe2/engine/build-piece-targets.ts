import {
  UNCHANGED_PLAN,
  type Poe2BuildPlan,
  type Poe2MeasuredPlan,
  type Poe2PieceTarget,
  type Poe2PieceTargetOptions,
  type Poe2PieceTargets
} from '../../../shared/poe2/engine'
import { affixSets, losesNothing, worthOf } from '../../../shared/poe2/upgrades'
import { raiseMargins } from './build-optimizer-margins'
import { findSocketTargets } from './build-socket-targets'
import type { SlotAffixes } from './pob-engine-pieces'
import { measurePlans, pieceAffixes, type SendToEngine } from './pob-engine-readings'

const SETS_MEASURED = 8
const MOST_TRIES = 3
const WORTH_CHANGING = 0.01
/** Among pieces that take something away, each number that falls counts against. */
const LOSS_COST = 0.02

/** Which piece to change first, and what to look for in the new one. Null when the engine cannot
 *  measure the build. */
export async function findPieceTargets(
  send: SendToEngine,
  options: Poe2PieceTargetOptions
): Promise<Poe2PieceTargets | null> {
  const { goal } = options
  const model = await pieceAffixes(options)(send)
  const today = model && (await measurePlans(send, [planWith([])]))
  if (!model || !today) {
    return null
  }
  const worth = (plan: Poe2MeasuredPlan): number => worthOf(plan.gain, goal, today.minion)

  const worthDespite = (plan: Poe2MeasuredPlan): number =>
    worth(plan) - LOSS_COST * plan.worse.length

  const bestFor = async (
    slot: SlotAffixes,
    path: readonly number[] = []
  ): Promise<Poe2PieceTarget | null> => {
    let margins: Readonly<Record<string, number>> = {}
    let best: Example[] = []
    let losing: Example[] = []
    for (let tries = 0; tries < MOST_TRIES; tries += 1) {
      const sets = affixSets({ ...model, before: slot.before }, slot.affixes, {
        goal,
        keep: SETS_MEASURED,
        most: slot.most,
        margins
      })
      const mods = sets.map((places) => places.flatMap((at) => slot.affixes[at].lines))
      const bases = sets.map((places) => baseFor(slot, places))
      const plans = mods.map((lines) =>
        planWith([{ slot: slot.slot, raw: [slot.raw, ...lines].join('\n') }], path)
      )
      const measured = await measurePlans(send, plans)
      const better = (measured?.plans ?? []).flatMap((change, at) => {
        const least = best[0] ? worth(best[0].change) : WORTH_CHANGING
        return change && worth(change) > least ? [{ change, mods: mods[at], base: bases[at] }] : []
      })
      best = [...best, ...better.filter(({ change }) => losesNothing(change))]
        .toSorted((one, other) => worth(other.change) - worth(one.change))
        .slice(0, 1)
      const refused = better.filter(({ change }) => !losesNothing(change))
      losing = [...losing, ...refused.filter(({ change }) => canWear(change))]
        .toSorted((one, other) => worthDespite(other.change) - worthDespite(one.change))
        .slice(0, 1)
      if (refused.length === 0) {
        break
      }
      margins = raiseMargins(
        margins,
        refused.map(({ change }) => change)
      )
    }
    const { slot: name, out, outUnread, lostSkills } = slot
    return (
      (best[0] ? best : losing).map(({ change: { gain, worse, lacks }, mods, base }) => {
        return { slot: name, out, base, outUnread, lostSkills, mods, gain, worse, lacks }
      })[0] ?? null
    )
  }

  const targets: Poe2PieceTarget[] = []
  const open = model.slots.filter(({ closed }) => !closed)
  for (const slot of open) {
    const target = await bestFor(slot)
    if (target) {
      targets.push(target)
    }
  }
  const ranked = targets.toSorted(
    (a, b) => worthOf(b.gain, goal, today.minion) - worthOf(a.gain, goal, today.minion)
  )
  return {
    measured: today.measured,
    minion: today.minion,
    targets: ranked.filter(losesNothing),
    tradeOffs: ranked.filter((target) => !losesNothing(target)),
    sockets: await findSocketTargets(send, model, options, { worth, exampleFor: bestFor }),
    keep: open
      .map(({ slot }) => slot)
      .filter((slot) => !targets.some((target) => target.slot === slot))
  }
}

type Example = {
  readonly change: Poe2MeasuredPlan
  readonly mods: readonly string[]
  readonly base: string
}

/** A plainer jewel when one takes every mod of the example, since they are easier to find. */
const baseFor = ({ affixes, base }: SlotAffixes, places: readonly number[]): string => {
  const [first, ...others] = places.map((at) => affixes[at].bases)
  return first?.find((name) => others.every((bases) => bases.includes(name))) ?? base
}

const planWith = (items: Poe2BuildPlan['items'], add: readonly number[] = []): Poe2BuildPlan => ({
  ...UNCHANGED_PLAN,
  items,
  add
})

/** Nothing it asks for is missing, and no Spirit goes away: some minions or auras would not fit. */
const canWear = ({ lacks, worse, gain }: Poe2MeasuredPlan): boolean =>
  !worse.includes('Spirit') && losesNothing({ gain, lacks, worse: [] })
