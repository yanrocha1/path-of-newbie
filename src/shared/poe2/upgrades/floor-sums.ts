import type { SearchGoal } from '../trade/item-search'

/** Parallel lists: which number changes, and by how much. */
export type NumberSum = { readonly at: readonly number[]; readonly by: readonly number[] }

type Numbers = Readonly<Record<string, number>>

/** Numbers PoB2 gave for one starting point, and the least each one may fall to. */
export type FloorModel = {
  readonly before: Numbers
  readonly floors: Numbers
  readonly minion: boolean
}

/** Taking a number below its floor costs far more than any point can give. */
const BROKEN_COST = 0.02
const BROKEN_SLOPE = 4

/** Life, evasion and resistances multiply each other here, so the parts are added as factors. Summed
 *  as they are, a gain and a loss of the same size would seem to cancel out. */
const MULTIPLIES = /(?:TotalEHP|TotalDPS)$/

function partOf(name: string, value: number, before: number): number {
  return MULTIPLIES.test(name) && before > 0
    ? before * Math.log1p(Math.max(-0.99, value / before))
    : value
}

export const NOTHING: NumberSum = { at: [], by: [] }

/** Changes turned into lists of numbers, since a search adds them up many thousand times. */
export class FloorSums {
  readonly count: number
  readonly sums: readonly NumberSum[]
  private readonly floors: Float64Array
  private readonly scales: Float64Array

  constructor(
    { before, floors, minion }: FloorModel,
    deltas: readonly Numbers[],
    goal: SearchGoal,
    margins: Numbers
  ) {
    // Added in another order, the last decimal changes, and a search may take another way.
    const names = Object.keys(floors).toSorted()
    const nameAt = new Map(names.map((name, index) => [name, index + 1]))
    const damage = minion ? 'hits' : 'damage'
    const share = (delta: Numbers, name: string): number =>
      Math.log1p(Math.max(-0.99, (delta[name] ?? 0) / (before[name] || Infinity)))
    this.count = names.length + 1
    this.sums = deltas.map((delta) => {
      const worth =
        (goal === 'toughness' ? 0 : share(delta, damage)) +
        (goal === 'damage' ? 0 : share(delta, 'toughness'))
      const kept = names.flatMap((name) => (name in delta ? [[name, delta[name]] as const] : []))
      return {
        at: [0, ...kept.map(([name]) => nameAt.get(name)!)],
        by: [worth, ...kept.map(([name, value]) => partOf(name, value, before[name] ?? 0))]
      }
    })
    this.floors = Float64Array.from([
      0,
      ...names.map((name) => floors[name] + (margins[name] ?? 0) - (before[name] ?? 0))
    ])
    this.scales = Float64Array.from([
      1,
      // Ten points of an attribute weigh as much as a tenth of any other number.
      ...names.map((name) =>
        name.startsWith('+') ? 100 : Math.max(Math.abs(before[name] ?? 0), 0.1)
      )
    ])
  }

  add(total: Float64Array, sum: NumberSum, sign: 1 | -1): void {
    for (let index = 0; index < sum.at.length; index += 1) {
      total[sum.at[index]] += sign * sum.by[index]
    }
  }

  private brokenBy(name: number, value: number): number {
    const short = this.floors[name] - value
    return short > 1e-9 ? BROKEN_COST + (BROKEN_SLOPE * short) / this.scales[name] : 0
  }

  /** How many numbers are below their floors. */
  broken(total: Float64Array): number {
    return total.reduce(
      (sum, value, name) => sum + Number(name > 0 && this.brokenBy(name, value) > 0),
      0
    )
  }

  score(total: Float64Array): number {
    let score = total[0]
    for (let name = 1; name < this.count; name += 1) {
      score -= this.brokenBy(name, total[name])
    }
    return score
  }

  /** What it gives to the goal alone, whatever it breaks. */
  goalOf({ at, by }: NumberSum): number {
    return at[0] === 0 ? by[0] : 0
  }

  /** How much the score would change with one more sum. */
  gain(total: Float64Array, sum: NumberSum): number {
    let gain = 0
    for (let index = 0; index < sum.at.length; index += 1) {
      const name = sum.at[index]
      gain +=
        name === 0
          ? sum.by[index]
          : this.brokenBy(name, total[name]) - this.brokenBy(name, total[name] + sum.by[index])
    }
    return gain
  }
}
