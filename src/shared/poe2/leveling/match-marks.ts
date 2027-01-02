import { bonusStep, withoutYesOf, type LevelingMarks, type MatchedAt } from './leveling-saved'
import { rewardOf, type FoundBonuses, type SaidBonuses, type Way } from './match-ways'

/** Of the character from now on, and known to come from matching: what they mark by hand weighs more. */
export function withMatched(
  marks: LevelingMarks,
  { bonuses, fits, unfit }: Way,
  at: MatchedAt
): LevelingMarks {
  const ids = Object.keys(bonuses)
  const own = ids.reduce((now, id) => withoutYesOf(now, bonusStep(id)), marks)
  const steps = { ...own.steps }
  const options = { ...own.options }
  for (const id of ids) {
    const found = bonuses[id]!
    const step = bonusStep(id)
    if (rewardOf(id).options.length === 0) {
      steps[step] = found === true
    } else if (typeof found === 'string') {
      steps[step] = true
      options[step] = found
    } else {
      // Which of the others they took, or none, the number does not tell.
      delete options[step]
    }
  }
  const isHand = (id: string): boolean => {
    const step = bonusStep(id)
    return (
      marks.steps[step] !== undefined &&
      !marks.byMatch?.includes(step) &&
      marks.steps[step] === steps[step] &&
      marks.options[step] === options[step]
    )
  }
  const found = ids.filter((id) => !isHand(id)).map(bonusStep)
  return {
    ...own,
    steps,
    options,
    byMatch: [...new Set([...(own.byMatch ?? []), ...found])],
    // Each number has its own reading: one left out keeps the last, and one that did not fit has none.
    matched: {
      ...Object.fromEntries(
        Object.entries(own.matched ?? {}).filter(([one]) => !unfit.some((not) => not === one))
      ),
      ...Object.fromEntries(fits.map((one) => [one, at]))
    },
    matchedAt: at.at
  }
}

/** What these marks say of each bonus, and who said it. */
export function saidBonuses({ steps, options, byMatch = [] }: LevelingMarks): SaidBonuses {
  const prefix = bonusStep('')
  const all = Object.entries(steps)
    .filter(([step]) => step.startsWith(prefix))
    .map(([step, has]) => [step, has && (options[step] ?? true)] as const)
  const of = (isMatch: boolean): FoundBonuses =>
    Object.fromEntries(
      all
        .filter(([step]) => byMatch.includes(step) === isMatch)
        .map(([step, one]) => [step.slice(prefix.length), one])
    )
  return { byHand: of(false), byMatch: of(true) }
}
