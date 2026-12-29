import type { Poe2CalculatedStats, Poe2ResistanceStat } from '../../../../shared/poe2/engine'

export type ResistanceId = 'fire' | 'cold' | 'lightning' | 'chaos'
export type AttributeId = 'strength' | 'dexterity' | 'intelligence'

/** What the screens show beside the numbers the conversation can point at. Null is not known. */
export type MoreNumbers = {
  mana: number | null
  spirit: { free: number; all: number } | null
  attributes: Record<AttributeId, number | null>
  /** The attributes something worn asks more of, with what the build takes off the requirements. */
  short: readonly ('str' | 'dex' | 'int')[]
  /** The most each one can be with the points whose choice nobody told. */
  most?: Poe2CalculatedStats['attributes']['most']
  effectiveLife: number | null
  /** The most each resistance may count, and what goes beyond it. */
  limits: Record<ResistanceId, { max: number | null; over: number }>
}

const whole = (value: number | null): number | null =>
  value === null || !Number.isFinite(value) ? null : Math.round(value)

const limitOf = ({ max, overCap }: Poe2ResistanceStat): { max: number | null; over: number } => ({
  max: whole(max),
  over: Math.max(0, whole(overCap) ?? 0)
})

export function moreNumbers({
  resources,
  attributes,
  defences,
  resistances
}: Poe2CalculatedStats): MoreNumbers {
  const all = whole(resources.spirit)
  const free = whole(resources.spiritUnreserved)
  return {
    mana: whole(resources.mana),
    spirit: all === null || free === null ? null : { free, all },
    attributes: {
      strength: whole(attributes.str),
      dexterity: whole(attributes.dex),
      intelligence: whole(attributes.int)
    },
    // Nothing asked comes as null.
    short: [
      ...((attributes.reqStr ?? 0) > (attributes.str ?? 0) ? (['str'] as const) : []),
      ...((attributes.reqDex ?? 0) > (attributes.dex ?? 0) ? (['dex'] as const) : []),
      ...((attributes.reqInt ?? 0) > (attributes.int ?? 0) ? (['int'] as const) : [])
    ],
    ...(attributes.most && { most: attributes.most }),
    effectiveLife: whole(defences.totalEhp),
    limits: {
      fire: limitOf(resistances.fire),
      cold: limitOf(resistances.cold),
      lightning: limitOf(resistances.lightning),
      chaos: limitOf(resistances.chaos)
    }
  }
}
