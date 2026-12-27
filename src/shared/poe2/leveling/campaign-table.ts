import table from './campaign-table.json'
import type {
  LevelingActId,
  LevelingGain,
  LevelingSpoiler,
  LevelingText,
  LevelingTotals
} from './leveling-types'

/** What a bonus adds to the sums of the campaign. */
export type CampaignGives = Partial<LevelingTotals>

export type CampaignReward = {
  readonly id: string
  readonly act: LevelingActId
  /** Of the area it is in; null in the endgame. */
  readonly level: number | null
  /** Without areas, bosses or quests: those are only in `spoiler`. */
  readonly title: LevelingText
  readonly gains: readonly LevelingGain[]
  readonly gives: CampaignGives
  readonly options: readonly {
    readonly id: string
    readonly gives: LevelingText
    readonly adds: CampaignGives
  }[]
  /** In the passive tree; the passive points have none. */
  readonly node: number | null
  /** What the game may write in its log when it is taken. */
  readonly logId: string | null
  readonly spoiler: LevelingSpoiler
}

type CampaignTable = {
  readonly acts: readonly {
    readonly id: LevelingActId
    readonly from: number
    readonly to: number | null
    readonly penalty: readonly number[]
    readonly goal: number | null
  }[]
  readonly penalties: readonly { readonly upTo: number | null; readonly loses: number }[]
  readonly rewards: readonly CampaignReward[]
  readonly ascensions: readonly {
    readonly upTo: number
    readonly act: LevelingActId
    readonly level: number | null
    readonly title: LevelingText
    readonly spoiler: LevelingSpoiler
  }[]
  readonly flasks: readonly {
    readonly level: number
    readonly name: string
    readonly life: number
    readonly mana: number
  }[]
}

/** The campaign of the game 1.0, from `docs/path-of-newbie/campanha.json`. The AI never writes it. */
export const CAMPAIGN = table as CampaignTable

/** Their places in the passive tree: the campaign gives them, and nobody spends a point there. */
export const REWARD_NODES: ReadonlySet<number> = new Set(
  CAMPAIGN.rewards.flatMap(({ node }) => node ?? [])
)

/** What the elemental resistances lose in an area of this level. */
export const penaltyOfArea = (level: number): number =>
  CAMPAIGN.penalties.find(({ upTo }) => upTo === null || level <= upTo)?.loses ?? 0

/** The act somebody of this level is most likely in. */
export const actOfLevel = (level: number): LevelingActId =>
  CAMPAIGN.acts.findLast(({ from }) => from <= level)?.id ?? 1
