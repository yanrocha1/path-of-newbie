import {
  UNCHANGED_PLAN,
  type Poe2GemStep,
  type Poe2GemUpgrades,
  type Poe2MeasuredPlan,
  type Poe2PlanGem
} from '../../../shared/poe2/engine'
import { measurePlans, type EngineReading } from './pob-engine-readings'
import { asList, asRec, numOrNull } from './pob-engine-upgrade-values'

const stepOf = ({ gain, worse, lacks }: Poe2MeasuredPlan, to: number): Poe2GemStep => ({
  to,
  gain,
  worse,
  lacks
})

/** Each skill gem at the best level and quality within reach, by itself and all together. */
export const gemUpgrades: EngineReading<Poe2GemUpgrades> = async (send) => {
  const gems = asList(asRec(await send({ op: 'gemLevels' })).gems).map((raw) => ({
    group: numOrNull(raw.group) ?? 0,
    skill: String(raw.name ?? ''),
    level: numOrNull(raw.level) ?? 0,
    quality: numOrNull(raw.quality) ?? 0,
    mostLevel: numOrNull(raw.mostLevel) ?? 0,
    mostQuality: numOrNull(raw.mostQuality) ?? 0
  }))
  const steps = gems.flatMap((gem): { readonly gem: typeof gem; readonly plan: Poe2PlanGem }[] => [
    ...Array.from({ length: gem.mostLevel - gem.level }, (_, at) => ({
      gem,
      plan: { group: gem.group, level: gem.level + at + 1 }
    })),
    ...(gem.mostQuality > gem.quality
      ? [{ gem, plan: { group: gem.group, quality: gem.mostQuality } }]
      : [])
  ])
  const all = gems.map(({ group, mostLevel, mostQuality }) => ({
    group,
    level: mostLevel,
    quality: mostQuality
  }))
  const plans = [all, ...steps.map(({ plan }) => [plan])]
  const measured = await measurePlans(
    send,
    plans.map((one) => ({ ...UNCHANGED_PLAN, gems: one }))
  )
  if (!measured) {
    return null
  }
  const [together, ...alone] = measured.plans
  const stepsOf = (gem: (typeof gems)[number], kind: 'level' | 'quality'): readonly Poe2GemStep[] =>
    steps.flatMap(({ gem: one, plan }, at) => {
      const [to, change] = [plan[kind], alone[at]]
      return one === gem && to !== undefined && change ? [stepOf(change, to)] : []
    })
  return {
    measured: measured.measured,
    minion: measured.minion,
    gems: gems
      .filter((gem) => steps.some((step) => step.gem === gem))
      .map((gem) => ({
        group: gem.group,
        skill: gem.skill,
        level: gem.level,
        quality: gem.quality,
        toLevels: stepsOf(gem, 'level'),
        toQuality: stepsOf(gem, 'quality')[0] ?? null
      })),
    together:
      steps.length > 0 && together
        ? { gain: together.gain, worse: together.worse, lacks: together.lacks }
        : null
  }
}
