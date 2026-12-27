import type { SwapWorseId } from './swap-worse'

/** `percent`: 1 is the game's normal, shown as 100%. `share`: already in percent. */
export type ChangeUnit = 'percent' | 'share' | 'seconds' | 'per-second' | 'count'

export const CHANGE_UNITS: Readonly<Record<SwapWorseId, ChangeUnit>> = {
  damage: 'count',
  moveSpeed: 'percent',
  skillMoveSpeed: 'percent',
  area: 'percent',
  duration: 'percent',
  spirit: 'count',
  freeSpirit: 'count',
  effectiveLife: 'count',
  life: 'count',
  shield: 'count',
  fire: 'share',
  cold: 'share',
  lightning: 'share',
  chaos: 'share',
  mana: 'count',
  lifeRegen: 'per-second',
  shieldRegen: 'per-second',
  manaRegen: 'per-second',
  shieldRecharge: 'per-second',
  shieldDelay: 'seconds',
  block: 'share',
  spellBlock: 'share',
  projectiles: 'count',
  pierce: 'count',
  cooldown: 'seconds',
  revival: 'seconds',
  presence: 'count',
  stun: 'count',
  ailment: 'count',
  charms: 'count'
}

type Change = { readonly what: SwapWorseId; readonly before: number; readonly after: number }
type Shown = { readonly value: number; readonly digits: number }

/** The two numbers of a change as every card writes them. When they would read the same, both get one
 *  more decimal (a second has one already, for a short wait is felt); null when not even that tells
 *  them apart, and then the change is not listed. */
export function shownChange({ what, before, after }: Change): {
  readonly before: Shown
  readonly after: Shown
} | null {
  const unit = CHANGE_UNITS[what]
  const usual = (number: number): Shown => {
    const value = unit === 'percent' ? number * 100 : number
    const isShort = unit === 'seconds' || (Math.abs(value) < 20 && !Number.isInteger(value))
    return { value, digits: isShort ? 1 : 0 }
  }
  const closer = ({ value }: Shown): Shown => ({ value, digits: unit === 'seconds' ? 2 : 1 })
  const [was, is] = [usual(before), usual(after)]
  return (
    [
      { before: was, after: is },
      { before: closer(was), after: closer(is) }
    ].find((one) => written(one.before) !== written(one.after)) ?? null
  )
}

/** Rounded as the screen rounds it, in any language. */
const written = ({ value, digits }: Shown): string =>
  value.toLocaleString('en-US', { maximumFractionDigits: digits })

export const isShownChange = (change: Change): boolean => shownChange(change) !== null
