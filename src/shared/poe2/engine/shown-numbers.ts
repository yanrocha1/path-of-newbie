import type { StatId } from '../highlight-targets'
import type { Poe2CalculatedStats } from './engine-types'
import type { HeraldEstimate, UnknownDamage } from './herald-estimate'

/** Whose damage the screens show: the player's, all the minions' together, or a single minion's. */
export type DamageOf = 'player' | 'minions' | 'oneMinion'

export function shownDamageOf(stats: Poe2CalculatedStats): DamageOf {
  const { fullDps, fullDpsSource, damageSource } = stats.offence
  if (fullDps) {
    // A total that also counts the player's own skills is not the minions'.
    return fullDpsSource === 'minion' ? 'minions' : 'player'
  }
  return damageSource === 'minion' ? 'oneMinion' : 'player'
}

/** The skill a damage is of, by its English name; null when it adds up several. */
export type DamageSkill = string | null

/** Whose number the damage on the screens is, as the engine counted it and never as the app supposes.
 *  Undefined while there is no damage to speak of. */
export function shownDamageSkill(stats: Poe2CalculatedStats): DamageSkill | undefined {
  const { fullDps, combinedDps, totalDps, skills } = stats.offence
  if (fullDps) {
    const [first, ...others] = new Set(skills.map(({ name }) => name))
    return first && others.length === 0 ? first : null
  }
  if (!combinedDps && !totalDps) {
    return undefined
  }
  // The explosion takes the place of the damage, and the main skill is still the one played.
  return (shownEstimate(stats)?.name ?? stats.phase.mainSkill) || undefined
}

/** What the engine cannot count of the damage: a part of it, or all. */
export const unknownDamageOf = ({ offence }: Poe2CalculatedStats): UnknownDamage | null =>
  offence.unknown === 'zero' && (offence.fullDps || offence.combinedDps || offence.totalDps)
    ? null
    : (offence.unknown ?? null)

/** The estimate the shown damage is; null when it is the engine's own number. */
export const shownEstimate = ({ offence }: Poe2CalculatedStats): HeraldEstimate | null =>
  offence.herald?.isShown ? offence.herald : null

/** The explosion that does less than the attack, and is in no number. */
export const estimateBeside = ({ offence }: Poe2CalculatedStats): HeraldEstimate | null =>
  offence.herald && !offence.herald.isShown ? offence.herald : null

/** The skill the person plays: an explosion is fed by the attack, whichever of the two is bigger. */
export const playedSkill = (stats: Poe2CalculatedStats): string =>
  stats.offence.herald?.source ?? stats.phase.mainSkill

/** The attack and the explosion, each under its own name: whoever compares two builds looks at both, for
 *  one may grow while the other falls. Null without an explosion. */
export function bothDamages({ offence: { herald } }: Poe2CalculatedStats): {
  readonly attack: number | null
  readonly skill: DamageSkill
  readonly explosion: number
} | null {
  return herald
    ? { attack: herald.attack, skill: herald.attackSkill, explosion: herald.damagePerSecond ?? 0 }
    : null
}

/** The damage of that same skill in other numbers. When they have none, the one they show, which is then of
 *  another skill and has to say its name. Undefined without a damage. */
export function damageOfSame(
  skill: DamageSkill | undefined,
  {
    stats,
    damageSkill,
    facts
  }: {
    readonly stats: Partial<Readonly<Record<StatId, number>>>
    readonly damageSkill?: DamageSkill | undefined
    readonly facts?: NumberFacts | null
  }
): { readonly damage: number; readonly other: DamageSkill | undefined } | undefined {
  if (stats.damage === undefined) {
    return undefined
  }
  if (skill === undefined || skill === damageSkill) {
    return { damage: stats.damage, other: undefined }
  }
  const { estimate, beside } = facts ?? {}
  const hidden =
    beside?.name === skill
      ? beside.damagePerSecond
      : estimate?.attackSkill === skill
        ? estimate.attack
        : null
  return hidden
    ? { damage: Math.round(hidden), other: undefined }
    : { damage: stats.damage, other: damageSkill }
}

/** Between the two names in the engine's, when a change is judged by both. */
const AND = ' + '

/** The skill of the attack in what a change was judged by. */
export const attackIn = (skill: DamageSkill | undefined): DamageSkill | undefined =>
  skill?.split(AND)[0] ?? skill

/** What the screens say in words beside the numbers. */
export type NumberFacts = {
  readonly chaosImmune: boolean
  readonly estimate: HeraldEstimate | null
  readonly beside: HeraldEstimate | null
  readonly unknownDamage: { readonly why: UnknownDamage; readonly skill: string } | null
}

export function numberFacts(stats: Poe2CalculatedStats): NumberFacts {
  const why = unknownDamageOf(stats)
  return {
    chaosImmune: stats.chaosImmune === true,
    estimate: shownEstimate(stats),
    beside: estimateBeside(stats),
    unknownDamage: why && { why, skill: stats.offence.unknownSkill ?? stats.phase.mainSkill }
  }
}

/** The numbers the screens show, from the engine's. A missing one stays missing, never zero. */
export function shownNumbers(stats: Poe2CalculatedStats): Partial<Record<StatId, number>> {
  const { fullDps, combinedDps, totalDps } = stats.offence
  const all: Record<StatId, number | null> = {
    life: stats.resources.life,
    shield: stats.resources.energyShield,
    // Full damage is zero until the file includes a skill in it, and the others are when the engine
    // does not know how the person hits: nobody hits for nothing.
    damage: fullDps || combinedDps || totalDps || null,
    fire: stats.resistances.fire.value,
    cold: stats.resistances.cold.value,
    lightning: stats.resistances.lightning.value,
    // Said in words: whoever takes no chaos damage has none missing.
    chaos: stats.chaosImmune ? null : stats.resistances.chaos.value
  }
  return Object.fromEntries(
    Object.entries(all).flatMap(([stat, value]) =>
      value === null || !Number.isFinite(value) ? [] : [[stat, Math.round(value)]]
    )
  )
}
