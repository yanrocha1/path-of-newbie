import { PROVEN_CURVES, PROVEN_MS, type CurvePoint } from './curve'
import starter from './starter-curve.json'

const isNumber = (raw: unknown): raw is number => typeof raw === 'number'
function pointIn([curve, value, divines, readAt, hours]: readonly unknown[]): CurvePoint | null {
  return typeof curve === 'string' && [value, divines, readAt, hours].every(isNumber)
    ? {
        curve,
        value: Number(value),
        divines: Number(divines),
        readAt: Number(readAt),
        hours: Number(hours)
      }
    : null
}

/** What comes with the app, for who has copied nothing yet: only the curves that were proven, only of the
 *  league it was read in, and only for as long as it was measured to hold. In divine, so the rate of the
 *  day puts it right. Made by `config/scripts/poe2/price-curve.mjs starter`. */
export function starterPoints(league: string, now: number): readonly CurvePoint[] {
  return league === starter.league
    ? starter.points
        .flatMap((row) => pointIn(row) ?? [])
        .filter(({ readAt }) => now - readAt <= PROVEN_MS)
    : []
}

export const starterText = (points: readonly CurvePoint[], league: string): string => {
  const rows = points
    .filter(({ curve }) => PROVEN_CURVES.includes(curve))
    .map(({ curve, value, divines, readAt, hours }) =>
      JSON.stringify([
        curve,
        Math.round(value),
        Number(divines.toPrecision(4)),
        Math.round(readAt),
        Math.round(hours ?? 0)
      ])
    )
  return `{\n  "league": ${JSON.stringify(league)},\n  "points": [\n    ${rows.join(',\n    ')}\n  ]\n}\n`
}
