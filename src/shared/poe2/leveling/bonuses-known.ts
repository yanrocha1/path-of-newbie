import { CAMPAIGN, REWARD_NODES } from './campaign-table'
import { bonusStep, type LevelingMarks } from './leveling-saved'
import type { LevelingPerson } from './person-now'
import { absentFor, type BonusesKnown } from './points-purse'

/** This many levels after a bonus, who follows the campaign has it. */
const LEVELS_AFTER = 2

/** What the person said of each bonus, and then what the game wrote. */
export function bonusesKnown(
  marks: LevelingMarks,
  { rewards, absent, taken, level }: LevelingPerson,
  isFree: (point: number) => boolean = () => false
): BonusesKnown {
  const of = (isIt: (id: string, said: boolean | undefined) => boolean): ReadonlySet<string> =>
    new Set(
      CAMPAIGN.rewards.map(({ id }) => id).filter((id) => isIt(id, marks.steps[bonusStep(id)]))
    )
  const told = of((id, said) => said ?? rewards.has(id))
  const said = of((_, mark) => mark === false)
  const byGame = of(
    (id, mark) => mark === undefined && absent?.has(id) === true && !rewards.has(id)
  )
  const spent = [...(taken ?? [])].filter((id) => !isFree(id) && !REWARD_NODES.has(id)).length
  const sure = absentFor({ told, absent: byGame }, level, spent)
  return { told, absent: new Set([...said, ...sure]) }
}

/** Whether to ask, in one line and only once, if they took all of them: with one that gives points already
 *  behind, and nobody knows of it. */
export const asksOfAll = (
  { asked }: LevelingMarks,
  { level }: LevelingPerson,
  { told, absent }: BonusesKnown
): boolean =>
  asked !== true &&
  level !== null &&
  CAMPAIGN.rewards.some(
    (one) =>
      one.gives.points !== undefined &&
      one.level !== null &&
      one.level + LEVELS_AFTER <= level &&
      !told.has(one.id) &&
      !absent.has(one.id)
  )
