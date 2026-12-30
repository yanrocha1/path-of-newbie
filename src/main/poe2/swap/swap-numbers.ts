import {
  bothDamages,
  playedSkill,
  unknownDamageOf
} from '../../../shared/poe2/engine/shown-numbers'
import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import type { SwapCard, SwapNumbers } from '../../../shared/poe2/swap'
import type { FeltStep } from '../plan/plan-feel'
import type { SwapWatched } from './swap-watch'

type DamageField = 'fullDps' | 'combinedDps' | 'totalDps'
const DAMAGE: readonly DamageField[] = ['fullDps', 'combinedDps', 'totalDps']

const rounded = (value: number | null): number | null => (value === null ? null : Math.round(value))

function numbersOf(stats: Poe2CalculatedStats, damage: DamageField): SwapNumbers {
  const { resources, resistances, offence } = stats
  return {
    life: rounded(resources.life),
    shield: rounded(resources.energyShield),
    damage: offence.unknown && !offence[damage] ? null : rounded(offence[damage]),
    fire: rounded(resistances.fire.value),
    cold: rounded(resistances.cold.value),
    lightning: rounded(resistances.lightning.value),
    chaos: rounded(resistances.chaos.value)
  }
}

function lacksAfter(before: Poe2CalculatedStats, after: Poe2CalculatedStats): SwapCard['lacks'] {
  const short = ({ attributes, resources }: Poe2CalculatedStats) => {
    // Path of Building leaves out a requirement only when nothing in the build asks for it.
    const less = (needs: number | null, has: number | null): number | null =>
      has === null ? null : Math.max(0, Math.ceil((needs ?? 0) - has))
    return {
      str: less(attributes.reqStr, attributes.str),
      dex: less(attributes.reqDex, attributes.dex),
      int: less(attributes.reqInt, attributes.int),
      spirit: less(0, resources.spiritUnreserved)
    }
  }
  const was = short(before)
  const is = short(after)
  const names = ['str', 'dex', 'int', 'spirit'] as const
  return Object.fromEntries(
    names.flatMap((name) => {
      const now = is[name]
      return now === null || now > (was[name] ?? 0) ? [[name, now]] : []
    })
  )
}

/** The same damage on both sides: a total beside a single skill's would invent a gain. */
export function comparedNumbers(
  before: Poe2CalculatedStats,
  after: Poe2CalculatedStats,
  counts: { readonly total: boolean; readonly group: number } | null
): Pick<SwapCard, 'before' | 'after' | 'effectiveLife' | 'damage' | 'explosion' | 'lacks'> {
  const field = DAMAGE.find((name) => before.offence[name] || after.offence[name]) ?? 'combinedDps'
  const isTotal = field === 'fullDps'
  // What one skill did says nothing of what another does.
  const isSame = isTotal || playedSkill(before) === playedSkill(after)
  const both = [bothDamages(before), bothDamages(after)] as const
  const [was, is] = both
  return {
    before: {
      ...numbersOf(before, field),
      ...(was && { damage: rounded(was.attack) }),
      ...(!isSame && { damage: null })
    },
    after: { ...numbersOf(after, field), ...(is && { damage: rounded(is.attack) }) },
    ...(both.some(Boolean) && {
      explosion: {
        before: rounded(was?.explosion ?? 0) ?? 0,
        after: rounded(is?.explosion ?? 0) ?? 0
      }
    }),
    effectiveLife: {
      before: rounded(before.defences.totalEhp),
      after: rounded(after.defences.totalEhp)
    },
    damage: {
      of: isTotal ? 'total' : 'main-skill',
      skill: playedSkill(after),
      from: (isTotal ? after.offence.fullDpsSource : after.offence.damageSource) ?? 'player',
      countsSwap:
        counts === null || (isTotal ? counts.total : counts.group === before.phase.mainSocketGroup),
      ...(unknownDamageOf(after) && {
        is: after.offence[field] ? ('part' as const) : ('unknown' as const)
      })
    },
    lacks: lacksAfter(before, after)
  }
}

type Side = { readonly stats: Poe2CalculatedStats; readonly watched: SwapWatched | null }

/** How much faster the main skill is and how much more it reaches, as the engine tells it of a plan. */
export function feltGain(before: Side, after: Side): FeltStep['gain'] {
  const more = (was: number | null | undefined, is: number | null | undefined): number | null =>
    was && typeof is === 'number' ? is / was - 1 : null
  const area = ({ watched }: Side): number | undefined =>
    watched?.now['=Minion.AreaOfEffectMod'] ?? watched?.now['=AreaOfEffectMod']
  // Never the pace of the attack beside that of the explosion.
  const speed = ({ stats: { offence } }: Side): number | null =>
    offence.herald ? offence.herald.attackSpeed : offence.speed
  return {
    speed: more(speed(before), speed(after)),
    area: more(area(before), area(after))
  }
}

/** Two readings of one build add the same numbers in another order; nothing else may differ. */
const SLACK = 1e-9

/** Every number and word of the two readings, so another tree with the same life does not pass. */
export function sameReading(one: unknown, other: unknown): boolean {
  if (typeof one === 'number' && typeof other === 'number') {
    return Math.abs(one - other) <= Math.max(1, Math.abs(one)) * SLACK
  }
  if (one && other && typeof one === 'object' && typeof other === 'object') {
    const values = new Map(Object.entries(other))
    const entries = Object.entries(one)
    return (
      entries.length === values.size &&
      entries.every(([key, value]) => values.has(key) && sameReading(value, values.get(key)))
    )
  }
  return one === other
}
