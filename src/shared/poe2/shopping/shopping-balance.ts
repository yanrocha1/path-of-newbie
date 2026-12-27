import type { Poe2CalculatedStats } from '../engine'

/** What a piece can bring and the character cannot go without. */
export const NEEDS = [
  'fire',
  'cold',
  'lightning',
  'strength',
  'dexterity',
  'intelligence',
  'spirit'
] as const
export type Need = (typeof NEEDS)[number]
export const RESISTANCES = ['fire', 'cold', 'lightning'] as const satisfies readonly Need[]

export type Tally = Readonly<Record<Need, number>>

export type Balance = {
  /** Resistances count what goes over the limit too: it is the slack. */
  readonly has: Tally
  readonly asks: Tally
}

export const NOTHING: Tally = {
  fire: 0,
  cold: 0,
  lightning: 0,
  strength: 0,
  dexterity: 0,
  intelligence: 0,
  spirit: 0
}

export const tally = (of: (need: Need) => number): Tally =>
  Object.fromEntries(NEEDS.map((need) => [need, of(need)])) as Tally

/** Null when any of it is not known: a sum with a hole in it would call short what is not. */
export function balanceOf(
  { resistances, attributes, resources }: Poe2CalculatedStats,
  goal: number
): Balance | null {
  const has: Readonly<Record<Need, number | null>> = {
    ...(Object.fromEntries(
      RESISTANCES.map((one) => {
        const { value, overCap } = resistances[one]
        return [one, value === null ? null : value + (overCap ?? 0)]
      })
    ) as Record<(typeof RESISTANCES)[number], number | null>),
    strength: attributes.str,
    dexterity: attributes.dex,
    intelligence: attributes.int,
    spirit: resources.spiritUnreserved
  }
  if (NEEDS.some((need) => has[need] === null)) {
    return null
  }
  return {
    has: tally((need) => Math.floor(has[need] ?? 0)),
    asks: {
      fire: goal,
      cold: goal,
      lightning: goal,
      strength: Math.ceil(attributes.reqStr ?? 0),
      dexterity: Math.ceil(attributes.reqDex ?? 0),
      intelligence: Math.ceil(attributes.reqInt ?? 0),
      spirit: 0
    }
  }
}

export type Lack = { readonly need: Need; readonly by: number }

/** The worst first. */
export const lacksOf = ({ has, asks }: Balance): readonly Lack[] =>
  NEEDS.flatMap((need) =>
    has[need] < asks[need] ? [{ need, by: asks[need] - has[need] }] : []
  ).toSorted((a, b) => b.by - a.by)

/** What was enough, or less short, before. */
export const brokenBy = (before: Balance, after: Balance): readonly Lack[] => {
  const was = new Map(lacksOf(before).map(({ need, by }) => [need, by]))
  return lacksOf(after).filter(({ need, by }) => by > (was.get(need) ?? 0))
}
