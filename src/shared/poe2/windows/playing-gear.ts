import { WEAPON_SETS, type WeaponSet } from '../live/own-and-goal'
import { fields, oneOf } from './fields'

export const GEAR_OF = ['own', 'goal'] as const
/** Whose pieces: those the person wears, or those the build asks for. Never both on one board. */
export type GearOf = (typeof GEAR_OF)[number]

export type PlayingBoard = {
  readonly whose: GearOf
  /** The person copied at least one, so there is another side to look at. */
  readonly hasOwn: boolean
  /** Null when neither the build nor the person has anything in a second set. */
  readonly weaponSet: WeaponSet | null
  /** The app does not know yet what the person wears in some place. */
  readonly asksForMore: boolean
}

export function readBoard(raw: unknown): PlayingBoard {
  const from = fields(raw, 'board')
  return {
    whose: oneOf(GEAR_OF, from.whose) ?? 'goal',
    hasOwn: from.hasOwn === true,
    weaponSet: WEAPON_SETS.find((set) => set === from.weaponSet) ?? null,
    asksForMore: from.asksForMore === true
  }
}
