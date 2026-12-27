import type { SearchGoal } from '../trade/item-search'
import { FloorSums, type FloorModel } from './floor-sums'

/** One mod a new piece could have, and what it alone adds to a bare one. */
export type AffixOption = {
  readonly affix: 'prefix' | 'suffix'
  readonly group: string
  readonly delta: Readonly<Record<string, number>>
}

const WIDTH = 40
/** A mod that hardly helps only makes the piece harder to find. */
const MOD_COST = 0.004

type Found = {
  readonly places: readonly number[]
  readonly total: Float64Array
  readonly score: number
}

/** Sets of mods the game allows together, best first: one of each group, up to the most of each side. */
export function affixSets(
  model: FloorModel,
  options: readonly AffixOption[],
  choice: {
    readonly goal: SearchGoal
    readonly keep: number
    readonly margins: Readonly<Record<string, number>>
    /** Most prefixes, and most suffixes: three, or two on a jewel. */
    readonly most?: number
  }
): readonly (readonly number[])[] {
  const sums = new FloorSums(
    model,
    options.map(({ delta }) => delta),
    choice.goal,
    choice.margins
  )
  const { most = 3 } = choice
  const fits = (places: readonly number[], next: number): boolean =>
    places.filter((at) => options[at].affix === options[next].affix).length < most &&
    places.every((at) => options[at].group !== options[next].group)
  const empty = new Float64Array(sums.count)
  let wave: readonly Found[] = [{ places: [], total: empty, score: sums.score(empty) }]
  const all: Found[] = []
  while (wave.length > 0) {
    const next = new Map<string, Found>()
    for (const { places, total } of wave) {
      options.forEach((_, at) => {
        if (!fits(places, at)) {
          return
        }
        const more = [...places, at].toSorted((a, b) => a - b)
        const key = more.join()
        if (!next.has(key)) {
          const sum = Float64Array.from(total)
          sums.add(sum, sums.sums[at], 1)
          next.set(key, {
            places: more,
            total: sum,
            score: sums.score(sum) - MOD_COST * more.length
          })
        }
      })
    }
    wave = [...next.values()].toSorted((a, b) => b.score - a.score).slice(0, WIDTH)
    all.push(...wave)
  }
  return all
    .toSorted((a, b) => b.score - a.score)
    .slice(0, choice.keep)
    .map(({ places }) => places)
}
