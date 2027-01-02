import { rm } from 'node:fs/promises'
import path from 'node:path'
import type { Poe2Attributes } from '../../../shared/poe2/engine'
import {
  attributesOfRewards,
  leftAt,
  type PersonRewards
} from '../../../shared/poe2/leveling/person-rewards'
import { readText, writeWhole } from '../saved-data/held-files'
import type { PassivePoints } from './passive-points'

const FILE = 'poe2-own-attributes.json'
const NAMES = ['str', 'dex', 'int'] as const
/** More than any character of the game reaches. */
export const MOST_OF_ATTRIBUTE = 5000

/** What the person read in the game, as the difference to what the app adds up. So another piece or
 *  point still counts. */
/** As kept for the character in play; null while it goes by the estimate. */
export type SaidOf = (
  taken: readonly number[],
  points: PassivePoints
) => Promise<SaidAttributes | null>

export type SaidAttributes = {
  readonly beyond: Poe2Attributes
  /** The points of any attribute that were in what they read. */
  readonly counted: readonly number[]
  /** Of the bonuses of the campaign when they read it: what the known ones gave and the others might. */
  readonly bonuses?: { readonly gave: Poe2Attributes; readonly might: Poe2Attributes }
}

/** What they read already had a bonus the app only knows of now: it is not added again. One they surely
 *  did not have then is new, and adds. */
export function saidWith(
  said: SaidAttributes | null,
  { has }: PersonRewards
): Pick<SaidAttributes, 'beyond' | 'counted'> | null {
  if (!said) {
    return null
  }
  const { beyond, counted, bonuses } = said
  const now = attributesOfRewards(has)
  const past = (name: keyof Poe2Attributes): number => {
    const more = now[name] - (bonuses?.gave[name] ?? 0)
    return beyond[name] - (more > 0 ? Math.min(more, bonuses?.might[name] ?? more) : more)
  }
  return { beyond: { str: past('str'), dex: past('dex'), int: past('int') }, counted }
}

export function isSaidAttributes(raw: unknown): raw is Poe2Attributes {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    NAMES.every((name) => {
      const value: unknown = Reflect.get(raw, name)
      return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MOST_OF_ATTRIBUTE
    })
  )
}

const isEach = (raw: unknown): boolean =>
  typeof raw === 'object' &&
  raw !== null &&
  NAMES.every((name) => Number.isFinite(Reflect.get(raw, name)))

const isKept = (raw: unknown): raw is SaidAttributes => {
  if (typeof raw !== 'object' || raw === null || !('beyond' in raw) || !('counted' in raw)) {
    return false
  }
  const { beyond, counted } = raw
  const bonuses: unknown = Reflect.get(raw, 'bonuses')
  return (
    isEach(beyond) &&
    Array.isArray(counted) &&
    counted.every(Number.isInteger) &&
    (bonuses === undefined ||
      (typeof bonuses === 'object' &&
        bonuses !== null &&
        isEach(Reflect.get(bonuses, 'gave')) &&
        isEach(Reflect.get(bonuses, 'might'))))
  )
}

const attributePoints = (taken: readonly number[], { byId }: PassivePoints): readonly number[] =>
  taken.filter((id) => byId.get(id)?.isAttribute)

/** What the app adds up of whoever read them. */
export type ReadOf = {
  readonly fixed: Poe2Attributes
  readonly taken: readonly number[]
  readonly points: PassivePoints
  readonly rewards: PersonRewards
  readonly level: number | null
}

export function asRead(said: Poe2Attributes, own: ReadOf): SaidAttributes {
  const left = leftAt(own.rewards, own.level)
  return {
    beyond: {
      str: said.str - own.fixed.str,
      dex: said.dex - own.fixed.dex,
      int: said.int - own.fixed.int
    },
    counted: attributePoints(own.taken, own.points),
    bonuses: {
      gave: attributesOfRewards(own.rewards.has),
      might: { str: left.str ?? 0, dex: left.dex ?? 0, int: left.int ?? 0 }
    }
  }
}

/** The numbers each character read in the game. One of any attribute given back takes with it what they
 *  said: nobody knows which attribute it was. */
export function ownAttributes(folder: string) {
  const file = path.join(folder, FILE)
  let work: Promise<unknown> = Promise.resolve()
  function next<T>(job: () => Promise<T>): Promise<T> {
    const mine = work.then(job)
    work = mine.catch(() => {})
    return mine
  }
  async function read(): Promise<Record<string, SaidAttributes>> {
    try {
      const raw: unknown = JSON.parse(await readText(file))
      return Object.fromEntries(
        Object.entries(Object(raw)).filter((one): one is [string, SaidAttributes] => isKept(one[1]))
      )
    } catch (error) {
      if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return {}
      }
      throw error
    }
  }
  return {
    of: (
      character: string,
      taken: readonly number[],
      points: PassivePoints
    ): Promise<SaidAttributes | null> =>
      next(async () => {
        const said = (await read())[character]
        const has = new Set(attributePoints(taken, points))
        return said?.counted.every((id) => has.has(id)) ? said : null
      }),
    say: (character: string, said: Poe2Attributes | null, own: ReadOf): Promise<void> =>
      next(async () => {
        const { [character]: _before, ...others } = await read()
        const mine = said && asRead(said, own)
        await writeWhole(file, JSON.stringify(mine ? { ...others, [character]: mine } : others))
      }),
    /** False when it stayed. */
    forget: (): Promise<boolean> =>
      next(() => rm(file, { force: true, maxRetries: 5, retryDelay: 100 })).then(
        () => true,
        (error: NodeJS.ErrnoException) => {
          console.error('[poe2] the said attributes were not erased', error.code)
          return false
        }
      )
  }
}
