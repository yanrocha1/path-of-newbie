import type { Poe2UpgradeGain } from '../../../shared/poe2/engine'
import type { SwapFeel } from '../../../shared/poe2/swap'
import { SMALL_STEP, mends, type PlannedStep, type PlanNumbers } from './plan-small-steps'

/** Below this, playing in another way is hardly worth it. */
const WORTH_A_NEW_FEEL = 0.05

/** How much more, against the steps before. */
export function moreThan<Name extends keyof Poe2UpgradeGain>(
  name: Name,
  gain: Pick<Poe2UpgradeGain, Name>,
  before: Pick<Poe2UpgradeGain, Name> | null
): number | null {
  const now = gain[name]
  return now === null ? null : (1 + now) / (1 + (before?.[name] ?? 0)) - 1
}

type Sides = {
  /** What the steps before this one gave; null for the first. */
  readonly gainBefore: Poe2UpgradeGain | null
  readonly before: PlanNumbers
  readonly after: PlanNumbers
  readonly mainGroup: number | null
  /** The names of the supports that end freezing, shocking and igniting. */
  readonly stoppers: ReadonlySet<string>
}

/** What the signs are read from: a step of a plan, or a swap by itself. */
export type FeltStep = {
  readonly supports: readonly Pick<PlannedStep['supports'][number], 'group' | 'out' | 'in'>[]
  readonly pieces: readonly Pick<PlannedStep['pieces'][number], 'lostSkills' | 'newSkills'>[]
  readonly changes: Pick<PlannedStep['changes'], 'gems'>
  readonly gain: Pick<Poe2UpgradeGain, 'speed' | 'area'>
}

/** The signs, each with how much it changes: -0.1 is a tenth less, and null is not a matter of how
 *  much. Only a change in the main skill's own gems, a piece that brings or takes a skill, or a
 *  support that ends the ailments is asked before: asking every time is tiring. */
export function feelOf(
  step: FeltStep,
  { gainBefore, before, after, mainGroup, stoppers }: Sides
): ReadonlyMap<SwapFeel, number | null> {
  const inMain = [...step.supports, ...step.changes.gems].some(({ group }) => group === mainGroup)
  const [was = 0, is = 0] = [before['=DurationMod'], after['=DurationMod']]
  const found = new Map<SwapFeel, number | null>()
  if (inMain) {
    const less = {
      speed: moreThan('speed', step.gain, gainBefore) ?? 0,
      area: moreThan('area', step.gain, gainBefore) ?? 0,
      duration: was > 0 ? is / was - 1 : 0
    }
    for (const name of ['speed', 'area', 'duration'] as const) {
      if (less[name] < -SMALL_STEP) {
        found.set(name, less[name])
      }
    }
  }
  if (step.pieces.some(({ lostSkills }) => lostSkills.length > 0)) {
    found.set('skill-lost', null)
  }
  if (step.pieces.some(({ newSkills }) => newSkills.length > 0)) {
    found.set('skill-new', null)
  }
  if (step.supports.some((one) => stoppers.has(one.in) && !stoppers.has(one.out ?? ''))) {
    found.set('no-freeze-shock-ignite', null)
  }
  return found
}

/** Too little damage and effective life to play in another way for, and nothing mended. */
export function givesLittle(before: PlanNumbers, after: PlanNumbers): boolean {
  return (
    !mends(before, after) &&
    ['damage', 'hits', 'toughness'].every((name) => {
      const [was = 0, is = 0] = [before[name], after[name]]
      return is < was * (1 + WORTH_A_NEW_FEEL) || is <= was
    })
  )
}
