import type { TableNumber } from '../../../../shared/poe2/paths'
import type { TextKey } from '../i18n/use-text'
import type { IconName } from '../shell/Icon'

/** Its words and its icon. */
export const TABLE_LOOKS: Readonly<Record<TableNumber, readonly [TextKey, IconName]>> = {
  total_dps: ['numbersTotal', 'damage'],
  main_skill_dps: ['numbersMainSkill', 'damage'],
  explosion_dps: ['damagePerSecond', 'damage'],
  life: ['life', 'life'],
  energy_shield: ['shield', 'shield'],
  effective_life: ['effectiveLife', 'life'],
  mana: ['mana', 'mana'],
  spirit_left: ['numbersSpirit', 'spirit'],
  max_physical_hit: ['numbersHitPhysical', 'guard'],
  max_fire_hit: ['numbersHitFire', 'fire'],
  max_cold_hit: ['numbersHitCold', 'cold'],
  max_lightning_hit: ['numbersHitLightning', 'lightning'],
  max_chaos_hit: ['numbersHitChaos', 'chaos'],
  fire_resistance: ['swapFire', 'fire'],
  cold_resistance: ['swapCold', 'cold'],
  lightning_resistance: ['swapLightning', 'lightning'],
  chaos_resistance: ['swapChaos', 'chaos'],
  strength: ['swapStr', 'strength'],
  dexterity: ['swapDex', 'dexterity'],
  intelligence: ['swapInt', 'intelligence']
}
