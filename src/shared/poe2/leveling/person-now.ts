import { actOfLevel, CAMPAIGN } from './campaign-table'
import type { SaidCampaign } from './leveling-ipc'
import { ENDGAME_ACT, type LevelingActId, type LevelingPlan } from './leveling-types'
import type { PointClues } from './points-purse'

/** What the game's log told of who plays the build. */
export type LevelingPerson = {
  readonly level: number | null
  /** The highest act of its areas, and the one they are in now. */
  readonly act: LevelingActId | null
  readonly actNow: LevelingActId | null
  /** The bonuses the game wrote as taken, by their ids in the table. */
  readonly rewards: ReadonlySet<string>
  /** Those they surely did not take, where all that the game wrote of them is known. */
  readonly absent?: ReadonlySet<string>
  /** Those with a name of the game's that the whole log never has. It proves nothing by itself. */
  readonly unwritten?: readonly string[]
  /** Points spent in the ascendancy. */
  readonly ascended: number
  /** All the points spent; null when the game did not tell them. */
  readonly taken: ReadonlySet<number> | null
  readonly clues?: PointClues
}
export const NOBODY: LevelingPerson = {
  level: null,
  act: null,
  actNow: null,
  rewards: new Set(),
  ascended: 0,
  taken: null
}

/** By this level nobody is still in the campaign. */
const SURELY_OVER = 70
/** And below this one nobody has ended it. */
const EARLIEST_END = 50

/** Empty where some of the log is missing. */
export const unwrittenIn = (
  campaign: { readonly rewards: readonly string[]; readonly absent?: readonly string[] } | undefined
): readonly string[] =>
  campaign?.absent
    ? CAMPAIGN.rewards
        .filter(({ id, logId }) => logId !== null && !campaign.rewards.includes(id))
        .map(({ id }) => id)
    : []

type Where = Pick<LevelingPlan, 'now' | 'nowFrom' | 'backIn' | 'over'>

/** The game itself shows that the campaign is over. */
export const hasEnded = ({ level, act }: Pick<LevelingPerson, 'level' | 'act'>): boolean =>
  act === ENDGAME_ACT || (level ?? 0) >= SURELY_OVER

/** The act they are in. The app may have begun to read the areas only now, with the person back in an
 *  early one: an act far behind their level is not their highest. */
export function whereOf(person: LevelingPerson, said: SaidCampaign): Where {
  const { level, act, actNow } = person
  const byLevel = level === null ? null : actOfLevel(level)
  const isBehind = act !== null && byLevel !== null && byLevel - act > 1
  const game = isBehind ? null : act
  const isOver = hasEnded(person)
  // Said of another character: the level of this one is still far from the end.
  const isOfAnother = level !== null && level < EARLIEST_END
  if (isOver || (said === 'done' && !isOfAnother)) {
    const backIn = actNow !== null && actNow !== ENDGAME_ACT ? actNow : null
    return {
      now: ENDGAME_ACT,
      nowFrom: isOver ? 'game' : 'person',
      backIn,
      over: { is: true, from: isOver ? 'game' : 'person' }
    }
  }
  // The level alone never says that the campaign ended.
  const likely = byLevel === ENDGAME_ACT ? 6 : byLevel
  const now = game ?? likely ?? 1
  return {
    now,
    nowFrom: game !== null ? 'game' : likely !== null ? 'level' : null,
    backIn: actNow !== null && actNow < now ? actNow : null,
    over: { is: false, from: null }
  }
}

/** False for who is surely still in it, whatever was said of another character. */
export function mayBeOver(person: LevelingPerson): boolean {
  const { now, nowFrom } = whereOf(person, null)
  const isInside = nowFrom === 'game' && now !== ENDGAME_ACT
  return !isInside && (person.level ?? EARLIEST_END) >= EARLIEST_END
}
