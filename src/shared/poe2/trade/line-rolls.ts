/** A number of a line with the range it may come in, as the game writes it: "24(16-24)". */
const ROLLED = /([+-]?\d+(?:\.\d+)?)\(([+-]?\d+(?:\.\d+)?)[-–]([+-]?\d+(?:\.\d+)?)\)/g

/** From here up in its range, a line is what makes the price. */
const NEAR_BEST = 0.8

export type LineRoll = {
  /** At the best its range gives, or close to it. */
  readonly isTop: boolean
  /** The least that is still so. */
  readonly topFrom: number
}

const mean = (numbers: readonly number[]): number =>
  numbers.reduce((sum, one) => sum + one, 0) / numbers.length

/** Null when the line does not say its range. */
export function rollOfLine(line: string): LineRoll | null {
  const said = [...line.matchAll(ROLLED)].map(([, value, one, other]) => ({
    value: Number(value),
    low: Math.min(Number(one), Number(other)),
    high: Math.max(Number(one), Number(other))
  }))
  if (said.length === 0) {
    return null
  }
  const [value, low, high] = [
    mean(said.map((one) => one.value)),
    mean(said.map((one) => one.low)),
    mean(said.map((one) => one.high))
  ]
  const topFrom = low + (high - low) * NEAR_BEST
  return { isTop: value >= topFrom, topFrom: Math.min(value, topFrom) }
}
