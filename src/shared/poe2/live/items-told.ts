import { isPropertyLine } from '../build/build-summary'
import { UNKNOWN_NAME } from '../build/summary-numbers'
import { officialBase, officialUnique } from '../build/game-names'
import { headOfItem, itemAlone } from '../copied-item'
import type { Poe2TreeNode } from '../tree'
import type { JewelLeftOut } from './live-state'
import { isJewelSlot, jewelSlot, socketOf, type WornPiece } from './own-pieces'

const MAX_LINES = 16

type Said = Record<string, unknown>

/** "(rune)" and the like come after a line when the game shows where it is from. */
const whole = (line: string): string => line.trim().replace(/\s*\((?:[a-z]+)\)$/, '')

/** Never the name of a rare, nor a line with a word the game's own properties do not use. */
export function itemSaid({ slot, text }: WornPiece): Said {
  const { name, base, rarity } = headOfItem(text)
  const all = itemAlone(text).split(/\r?\n/).map(whole)
  // What is above the first rule are its names, whatever words they are made of.
  const lines = all.slice(all.findIndex((line) => /^-{8}$/.test(line)) + 1)
  const properties = lines.filter(isPropertyLine)
  const socket = isJewelSlot(slot) ? socketOf(slot) : null
  // The last part of a jewel is what it gives.
  const given = all.slice(all.lastIndexOf('--------') + 1).filter(Boolean)
  const leftOut = given.filter((line) => !isPropertyLine(line)).length
  return {
    place: socket === null ? slot : `jewel socket ${socket}`,
    rarity,
    base: officialBase(base ?? '') ?? officialBase(name ?? '') ?? UNKNOWN_NAME,
    ...(rarity === 'unique' ? { name: officialUnique(name ?? '') ?? UNKNOWN_NAME } : {}),
    properties: properties.slice(0, MAX_LINES),
    ...(socket !== null && leftOut > 0 ? { propertiesNotShown: leftOut } : {})
  }
}

/** The game does not tell of the jewels: the person may have one there. */
export function emptySockets(own: readonly Poe2TreeNode[], pieces: readonly WornPiece[]): Said {
  const empty = own
    .filter(
      ({ id, kind }) => kind === 'jewel' && !pieces.some(({ slot }) => slot === jewelSlot(id))
    )
    .map(({ id }) => id)
  return empty.length > 0 ? { jewelSocketsWithNoneTold: empty } : {}
}

const LEFT_OUT = {
  whole: 'nothing of it is counted',
  around: 'what it changes in the points around is not counted',
  lines: 'some lines are not counted'
} as const
export const jewelsLeftOut = (jewels: readonly JewelLeftOut[] = []): Said =>
  jewels.length === 0
    ? {}
    : {
        jewelsNotWhole: Object.fromEntries(
          jewels.map(({ slot, what }) => [`jewel socket ${socketOf(slot)}`, LEFT_OUT[what]])
        )
      }
