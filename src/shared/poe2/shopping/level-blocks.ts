import { itemKey, SHOP_PLACES, type ShopPlace } from './shop-places'
import type { Poe2Build } from '../build'
import { phasesOf, selectionAtLevel } from '../build/phases'

export const USUAL_INTERVAL = 15
export const INTERVALS = { least: 5, most: 50 } as const
const LAST_LEVEL = 100

/** The levels at which to change pieces: each stage of the build that begins at least so many levels
 *  after the last one, and every so many levels where the build has no stage. */
export function blockStarts(build: Poe2Build | null, every: number): readonly number[] {
  const stages = build
    ? phasesOf(build).flatMap(({ level }) => (level === null ? [] : [level]))
    : []
  const starts: number[] = []
  let last = 0
  for (;;) {
    const from = last + every
    const next = stages.find((level) => level >= from && level < from + every) ?? from
    if (next >= LAST_LEVEL) {
      return starts
    }
    starts.push(next)
    last = next
  }
}

export type LevelBlock = {
  readonly at: number
  /** The level of the one after it; null for the last. */
  readonly until: number | null
  /** The person is in it and did not buy for it yet. */
  readonly isNow: boolean
}

/** Of the block in which the person is, unless its shopping is done; else the one that comes. Null after
 *  the last. `done` is the start of the last block they shopped for. */
export function blockFor(
  starts: readonly number[],
  level: number,
  done: number | null
): LevelBlock | null {
  const here = starts.findLastIndex((at) => at <= level)
  const isNow = here !== -1 && (done === null || done < starts[here]!)
  const index = isNow ? here : here + 1
  const at = starts[index]
  return at === undefined ? null : { at, until: starts[index + 1] ?? null, isNow }
}

export type BlockPiece = {
  readonly place: ShopPlace
  readonly name: string
  readonly base: string
  readonly isUnique: boolean
}

/** What the build changes from one block to the other, by its own stages. Empty when they are the same
 *  or the build has no stages with levels. */
export function piecesOfBlock(
  build: Poe2Build,
  { at }: Pick<LevelBlock, 'at'>,
  before: number
): readonly BlockPiece[] {
  const setAt = (level: number) => {
    const { itemSetId } = selectionAtLevel(build, level)
    return build.sets.items.find(({ id }) => id === itemSetId)?.slots ?? {}
  }
  const [was, will] = [setAt(before), setAt(at)]
  return SHOP_PLACES.flatMap((place) => {
    const [old, item] = [was[place], will[place]]
    return item && itemKey(item) !== itemKey(old)
      ? [{ place, name: item.name, base: item.base, isUnique: item.rarity === 'UNIQUE' }]
      : []
  })
}
