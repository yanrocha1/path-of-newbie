import type { StatId } from '../highlight-targets'
import type { Poe2CalculatedStats } from './engine-types'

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
  return combinedDps || totalDps ? stats.phase.mainSkill || undefined : undefined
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
    chaos: stats.resistances.chaos.value
  }
  return Object.fromEntries(
    Object.entries(all).flatMap(([stat, value]) =>
      value === null || !Number.isFinite(value) ? [] : [[stat, Math.round(value)]]
    )
  )
}
