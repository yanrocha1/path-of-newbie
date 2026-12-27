import type { Poe2Build } from '../../../shared/poe2/build'
import { officialBase, officialUnique } from '../../../shared/poe2/build/game-names'
import { headOfItem } from '../../../shared/poe2/copied-item'
import type { Poe2PieceWishes } from '../../../shared/poe2/engine'
import { OWN_SLOTS, type OwnSlot, type WornPiece } from '../../../shared/poe2/live'
import { familyOf, type BaseList, type ItemBase } from './base-list'

/** What the engine said of the person's own piece in a place; missing when it did not. */
export type PieceStatuses = Partial<Readonly<Record<OwnSlot, Poe2PieceWishes['status']>>>

/** A place of the build where the person still looks for something. */
export type Wanted = {
  readonly slot: OwnSlot
  /** The base the build has there. */
  readonly goal: ItemBase
  /** The person does not have that base yet. */
  readonly lacksBase: boolean
  /** The build's piece there is a unique the person does not have: on the ground only its base shows. */
  readonly isUnique: boolean
  /** Others of the same kind are worth a look from this level of base on; null when none is. */
  readonly likeFrom: number | null
}

/** Each change of the file asks the person to press a button in the game, so it is made for a few
 *  levels at once. */
export const LEVELS_AT_ONCE = 4
/** A base this much older than the person's level is no longer worth a look. */
const OLD_BY = 6
/** At the end what counts is no longer the level of the base. */
const NEWEST_TO_ASK = 70

export const levelOfFile = (level: number): number =>
  Math.floor(level / LEVELS_AT_ONCE) * LEVELS_AT_ONCE

/** These have no better and worse: any of them may have what the person needs. */
const WITHOUT_TIERS = new Set(['Rings', 'Amulets', 'Belts'])
/** Which one it is says everything. */
const ONLY_THE_BASE = new Set(['Charms'])

/** The newest base the person could wear `OLD_BY` levels ago: what is older than it stays quiet. */
export function newestAt(family: readonly ItemBase[], level: number): number {
  const until = Math.min(level - OLD_BY, NEWEST_TO_ASK)
  return Math.max(0, ...family.map((base) => base.level).filter((one) => one <= until))
}

export type Own = { readonly base: ItemBase | null; readonly name: string | null }

export function ownIn(worn: readonly WornPiece[], slot: OwnSlot, bases: BaseList): Own | null {
  const text = worn.find((one) => one.slot === slot)?.text
  if (text === undefined) {
    return null
  }
  const { base, name } = headOfItem(text)
  // A magic item has its base inside the name.
  const known = officialBase(base ?? name ?? '')
  return { base: (known && bases.get(known)) || null, name }
}

/** What the build still looks for, given what the person said they wear. With nothing said of a place,
 *  what the build has there is still to be found. */
export function wantedPieces(of: {
  readonly build: Poe2Build
  readonly itemSetId: string
  /** Null when nobody knows it. */
  readonly level: number | null
  readonly worn: readonly WornPiece[]
  readonly statuses: PieceStatuses
  readonly bases: BaseList
}): readonly Wanted[] {
  const { build, bases, worn, statuses } = of
  const slots = build.sets.items.find(({ id }) => id === of.itemSetId)?.slots ?? {}
  const level = of.level === null ? null : levelOfFile(of.level)
  return OWN_SLOTS.flatMap((slot): Wanted[] => {
    const goal = slots[slot]
    const base = goal && bases.get(officialBase(goal.base || goal.name) ?? '')
    if (!goal || !base) {
      return []
    }
    const { itemClass } = base
    const own = ownIn(worn, slot, bases)
    const isUnique = goal.rarity === 'UNIQUE' || goal.rarity === 'RELIC'
    if (isUnique && own && own.name === (officialUnique(goal.name) ?? goal.name)) {
      return []
    }
    if (ONLY_THE_BASE.has(itemClass)) {
      return own?.base === base && !isUnique
        ? []
        : [{ slot, goal: base, lacksBase: true, isUnique, likeFrom: null }]
    }
    const hasTiers = !WITHOUT_TIERS.has(itemClass)
    const from = hasTiers && level !== null ? newestAt(familyOf(bases, base), level) : 0
    const status = statuses[slot]
    const isBehind = hasTiers && own?.base ? own.base.level < from : false
    const isDone = own !== null && !isBehind && (status === 'good' || status === 'unique')
    // Without the level, "of the same kind" would be all of them.
    const likeFrom = isDone || (hasTiers && level === null) ? null : from
    const lacksBase = isUnique || (!isDone && own?.base !== base)
    return lacksBase || likeFrom !== null
      ? [{ slot, goal: base, lacksBase, isUnique, likeFrom }]
      : []
  })
}
