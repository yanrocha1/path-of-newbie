import type { WeaponSet } from '../live/said-rooms'
import type { MatchAnswer, MatchRequest } from './match-game'
import type { LevelingPlan, LevelingText } from './leveling-types'

export const POE2_LEVELING_CHANNELS = {
  get: 'poe2-leveling:get',
  mark: 'poe2-leveling:mark',
  choose: 'poe2-leveling:choose',
  tookAll: 'poe2-leveling:took-all',
  useOwn: 'poe2-leveling:use-own',
  readCampaign: 'poe2-leveling:read-campaign',
  sayCampaign: 'poe2-leveling:say-campaign',
  matchGame: 'poe2-leveling:match-game',
  /** Main to window: the plan is another one now. */
  tookRest: 'poe2-leveling:took-rest',
  changed: 'poe2-leveling:changed'
} as const

/** What the person said of the campaign; null until they answer. */
export type SaidCampaign = 'done' | 'not-yet' | null

/** The answer of whoever plays the build on the screens. */
export type CampaignNow = {
  readonly answer: SaidCampaign
  /** To give back with an answer, so that it is never of another one who came in meanwhile. */
  readonly whose: string
  /** Nobody ever answered in this version of the app. */
  readonly isNew: boolean
}

export type Poe2LevelingApi = {
  /** Of the build on the screens, by the path in use. Null without a build. */
  get: () => Promise<LevelingPlan | null>
  /** Marks a step or takes its mark away, also one the game told. False when it was not saved. The
   *  marks are of the build: another path of it has the same ones. */
  mark: (step: string, done: boolean) => Promise<boolean>
  /** Says which option of a bonus the person took, and marks it. Null takes only the option away. */
  choose: (step: string, option: string | null) => Promise<boolean>
  /** Whether the person took all the bonuses up to their level: asked once. Null takes a yes back. */
  tookAll: (all: boolean | null) => Promise<boolean>
  /** True puts what the AI wrote aside and shows the app's own; false brings it back whole. */
  useOwn: (own: boolean) => Promise<boolean>
  readCampaign: () => Promise<CampaignNow>
  /** On the disk before it answers. False when the screens are of another one now. A null `whose` is
   *  the one answer an older version had for every character, and it goes over nothing. */
  sayCampaign: (answer: Exclude<SaidCampaign, null>, whose: string | null) => Promise<boolean>
  /** The numbers the game shows of the character they play (`OwnPieces.character`), with these weapons:
   *  the bonuses of the campaign that explain them are marked, in every build of theirs. False when
   *  nothing was kept. */
  matchGame: (request: MatchRequest, of: string, weaponSet: WeaponSet) => Promise<MatchAnswer>
  /** That character has all that comes after the campaign: marked in every build of theirs. */
  tookRest: (of: string) => Promise<boolean>
  /** Another build, path, level or act, a mark, or what the AI wrote: ask again with `get`. */
  onChanged: (callback: () => void) => () => void
}

/** What the button that asks for the leveling writes in the conversation. */
export const LEVELING_ASK: LevelingText = {
  pt: 'Monta o leveling da minha build, ato por ato.',
  en: 'Set up the leveling of my build, act by act.'
}
