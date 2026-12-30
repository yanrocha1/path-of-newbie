import type { Poe2CalculatedStats } from '../engine'
import {
  bothDamages,
  shownDamageOf,
  shownDamageSkill,
  shownNumbers,
  type DamageOf,
  type DamageSkill
} from '../engine/shown-numbers'

export const SHOT_NUMBERS = [
  'life',
  'shield',
  'damage',
  'explosion',
  'fire',
  'cold',
  'lightning',
  'chaos',
  'mana'
] as const
export type ShotNumber = (typeof SHOT_NUMBERS)[number]

export const SHOT_REASONS = ['first', 'level', 'build', 'stage', 'piece'] as const

/** The numbers of a character at one moment: of their own level, points and pieces, with the skills
 *  of the build. */
export type CharacterShot = {
  readonly at: number
  /** What had just changed. */
  readonly why: (typeof SHOT_REASONS)[number]
  readonly level: number
  /** How many of their pieces count. */
  readonly pieces: number
  /** What is not known is missing, never zero. With an `explosion`, `damage` is the attack's. */
  readonly numbers: Partial<Record<ShotNumber, number>>
  readonly damageOf: DamageOf
  /** Missing in the shots of older versions, whose damage nobody can compare. */
  readonly damageSkill?: DamageSkill
  /** The game did not tell their points: they are those of the build. */
  readonly pointsOfBuild?: true
}

/** Oldest first; the last one is how the character is now. */
export type CharacterShots = {
  readonly character: string
  readonly shots: readonly CharacterShot[]
}

export function shotNumbers(
  stats: Poe2CalculatedStats
): Pick<CharacterShot, 'numbers' | 'damageOf' | 'damageSkill'> {
  const { mana } = stats.resources
  const both = bothDamages(stats)
  const damageSkill = both ? both.skill : shownDamageSkill(stats)
  return {
    numbers: {
      ...shownNumbers(stats),
      ...(both && {
        damage: both.attack === null ? undefined : Math.round(both.attack),
        explosion: Math.round(both.explosion)
      }),
      ...(mana !== null && { mana: Math.round(mana) }),
      // A damage of nobody knows what is compared with nothing.
      ...(damageSkill === undefined && { damage: undefined })
    },
    damageOf: shownDamageOf(stats),
    ...(damageSkill !== undefined && { damageSkill })
  }
}

export const MOST_COMPARED = 6

/** The damage of a minion is no change of the player's own, nor is that of one skill of another's. */
export const isSameDamage = (before: CharacterShot, now: CharacterShot): boolean =>
  before.damageOf === now.damageOf &&
  before.damageSkill !== undefined &&
  before.damageSkill === now.damageSkill

/** Without the explosion the other moment has, it is none: that may be a loss. */
export const numberIn = (
  { numbers }: CharacterShot,
  other: CharacterShot,
  id: ShotNumber
): number | undefined =>
  id === 'explosion' && other.numbers.explosion !== undefined && numbers.damage !== undefined
    ? (numbers.explosion ?? 0)
    : numbers[id]

/** The numbers known at both moments, the most important first. */
export function comparedNumbers(
  before: CharacterShot,
  now: CharacterShot
): readonly { readonly id: ShotNumber; readonly before: number; readonly now: number }[] {
  return SHOT_NUMBERS.flatMap((id) => {
    const [was, is] = [numberIn(before, now, id), numberIn(now, before, id)]
    const isSame = id !== 'damage' || isSameDamage(before, now)
    return was === undefined || is === undefined || !isSame || (was === 0 && is === 0)
      ? []
      : [{ id, before: was, now: is }]
  }).slice(0, MOST_COMPARED)
}

/** Kept one by one; the ones before them join. */
export const MOST_RECENT = 8
const JOINED_LEVELS = 10

/** Of the old ones, only the last of each ten levels stays. */
export function joinedShots<T extends Pick<CharacterShot, 'level'>>(
  shots: readonly T[]
): readonly T[] {
  const old = shots.slice(0, -MOST_RECENT)
  const tenOf = ({ level }: T): number => Math.floor(level / JOINED_LEVELS)
  return [
    ...old.filter((shot, at) => old[at + 1] === undefined || tenOf(old[at + 1]!) !== tenOf(shot)),
    ...shots.slice(-MOST_RECENT)
  ]
}

/** Pieces kept one after another within this time are one change of clothes. */
const SAME_CHANGE_MS = 60 * 60_000

export type PiecesChange = {
  /** Null when the app did not know the character before these pieces. */
  readonly before: CharacterShot | null
  readonly now: CharacterShot
}

/** How the character is, and how it was before the pieces kept last. A level in between is part of it;
 *  with another build or stage the skills are others, and nothing before that compares. */
export function sinceNewPieces(shots: readonly CharacterShot[]): PiecesChange | null {
  const now = shots.at(-1)
  if (!now) {
    return null
  }
  let at = shots.length - 1
  let first: number | null = null
  while (at > 0) {
    const [shot, earlier] = [shots[at]!, shots[at - 1]!]
    if (shot.why !== 'piece' && shot.why !== 'level') {
      break
    }
    if (shot.why === 'piece') {
      first = at
    }
    at -= 1
    if (first !== null && shot.at - earlier.at > SAME_CHANGE_MS) {
      break
    }
  }
  return { before: first === null ? null : shots[first - 1]!, now }
}
