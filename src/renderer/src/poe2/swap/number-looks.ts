import {
  CHANGE_UNITS,
  shownChange,
  type ChangeUnit,
  type SwapWorse,
  type SwapWorseId
} from '../../../../shared/poe2/swap'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import type { IconName } from '../shell/Icon'

/** Its words and its icon. */
export const NUMBER_LOOKS: Readonly<Record<SwapWorseId, readonly [TextKey, IconName]>> = {
  damage: ['damage', 'damage'],
  moveSpeed: ['swapMoveSpeed', 'speed'],
  skillMoveSpeed: ['swapSkillMoveSpeed', 'speed'],
  area: ['swapArea', 'atlas'],
  duration: ['swapDuration', 'undo'],
  spirit: ['swapSpirit', 'spirit'],
  freeSpirit: ['freeSpirit', 'spirit'],
  effectiveLife: ['effectiveLife', 'life'],
  life: ['life', 'life'],
  shield: ['shield', 'shield'],
  fire: ['swapFire', 'fire'],
  cold: ['swapCold', 'cold'],
  lightning: ['swapLightning', 'lightning'],
  chaos: ['swapChaos', 'chaos'],
  mana: ['mana', 'mana'],
  lifeRegen: ['swapLifeRegen', 'life'],
  shieldRegen: ['swapShieldRegen', 'shield'],
  manaRegen: ['swapManaRegen', 'mana'],
  shieldRecharge: ['swapShieldRecharge', 'shield'],
  shieldDelay: ['swapShieldDelay', 'shield'],
  block: ['swapBlock', 'shield'],
  spellBlock: ['swapSpellBlock', 'shield'],
  projectiles: ['swapProjectiles', 'damage'],
  pierce: ['swapPierce', 'damage'],
  cooldown: ['swapCooldown', 'undo'],
  revival: ['swapRevival', 'undo'],
  presence: ['swapPresence', 'overview'],
  stun: ['swapStun', 'strength'],
  ailment: ['swapAilment', 'cold'],
  charms: ['swapCharms', 'charm']
}

/** What comes after "dano", as the lines of a piece say it: "de frio", "elétrico". */
export const OF_ELEMENT = {
  fire: 'improveOfFire',
  cold: 'improveOfCold',
  lightning: 'improveOfLightning',
  chaos: 'improveOfChaos'
} as const satisfies Partial<Record<SwapWorseId, TextKey>>

/** Both numbers in words, or null for a change too small to be told. */
export function writtenChange(
  change: Pick<SwapWorse, 'what' | 'before' | 'after'>,
  { n }: Pick<Poe2Texts, 'n'>
): { readonly before: string; readonly after: string } | null {
  const shown = shownChange(change)
  const written = ({ value, digits }: { value: number; digits: number }): string =>
    `${n(value, digits)}${AFTER_NUMBER[CHANGE_UNITS[change.what]]}`
  return shown && { before: written(shown.before), after: written(shown.after) }
}

const AFTER_NUMBER: Readonly<Record<ChangeUnit, string>> = {
  percent: '%',
  share: '%',
  seconds: ' s',
  'per-second': '/s',
  count: ''
}
