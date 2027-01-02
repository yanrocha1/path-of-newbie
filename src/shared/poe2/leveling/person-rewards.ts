import type { RewardedNumber, RewardsLeft } from '../build/campaign-rewards'
import type { Poe2Attributes } from '../engine'
import type { LiveState } from '../live'
import { ENDGAME_LEVEL } from './act-levels'
import { bonusesKnown } from './bonuses-known'
import { CAMPAIGN, type CampaignReward } from './campaign-table'
import {
  bonusStep,
  NO_MARKS,
  saidNotAll,
  type LevelingMarks,
  type MatchedAt,
  type MatchedNumber
} from './leveling-saved'
import { ENDGAME_ACT } from './leveling-types'
import { NOBODY, whereOf } from './person-now'

/** A bonus the person took, as the tree of Path of Building has it. */
export type TakenReward = {
  readonly node: number
  /** What they chose in it; null for one that lets nobody choose. */
  readonly effectId: number | null
}
export type PersonRewards = {
  readonly has: readonly TakenReward[]
  /** What those nobody knows of could still give, at the most. */
  readonly left: RewardsLeft
  /** What each of those gives, and from which level somebody takes it. */
  readonly from?: readonly { readonly level: number; readonly gives: RewardsLeft }[]
  /** Some of `has` was told by nobody: whoever is past its act has it, unless they say they do not. */
  readonly assumed?: true
  /** They matched the numbers people see, and what may still be missing is all of after the campaign. */
  readonly isOnlyRest?: true
}

/** Who plays well takes a bonus this many levels before the table. */
const LEVELS_EARLY = 2

/** What nobody knows of and somebody of this level may already have. */
export function leftAt({ left, from = [] }: PersonRewards, level: number | null): RewardsLeft {
  const now: Partial<Record<RewardedNumber, number>> = { ...left }
  for (const one of level === null ? [] : from) {
    if (one.level > level! + LEVELS_EARLY) {
      for (const [number, amount] of Object.entries(one.gives) as [RewardedNumber, number][]) {
        now[number] = (now[number] ?? 0) - amount
      }
    }
  }
  return now
}

/** What each choice is in the tree of the game 1.0, and what it gives that a person may lack. */
export const CHOICES: Readonly<
  Record<string, { readonly effectId: number; readonly gives?: RewardsLeft }>
> = {
  'a2-charm/charges': { effectId: 59392 },
  'a2-charm/duration': { effectId: 53229 },
  'a3-veneno/stun': { effectId: 51539 },
  'a3-veneno/ailments': { effectId: 1322 },
  'a3-veneno/mana': { effectId: 23584 },
  'a4-frasco/life-flasks': { effectId: 37114 },
  'a4-frasco/mana-flasks': { effectId: 57480 },
  'a4-licao/one-defence': { effectId: 53541 },
  'a4-licao/mixed-defence': { effectId: 28333 },
  'a4-tat-raio/dexterity': { effectId: 27836, gives: { dex: 5 } },
  'a4-tat-raio/lightning': { effectId: 24890, gives: { lightning: 5 } },
  'a4-tat-frio/intelligence': { effectId: 29191, gives: { int: 5 } },
  'a4-tat-frio/cold': { effectId: 37405, gives: { cold: 5 } },
  'a4-tat-fogo/strength': { effectId: 28411, gives: { str: 5 } },
  'a4-tat-fogo/fire': { effectId: 47471, gives: { fire: 5 } }
}

function mayGive({ id, gives, options }: CampaignReward): RewardsLeft {
  const { spirit = 0, fire = 0, cold = 0, lightning = 0, charms = 0, manaPercent = 0 } = gives
  // Of one with a choice, the best for each number.
  const chosen = Object.assign({}, ...options.map((one) => CHOICES[`${id}/${one.id}`]?.gives))
  return { spirit, fire, cold, lightning, charms, mana: manaPercent, ...chosen }
}

/** What the game told of who is asked about. */
export type ToldOfPerson = Pick<LiveState, 'campaign'> & {
  readonly character: Pick<NonNullable<LiveState['character']>, 'level'> | null
}

/** What the bonuses they have give of each attribute. */
export const attributesOfRewards = (has: readonly TakenReward[]): Poe2Attributes => {
  const gives = has.flatMap(
    ({ effectId }) => Object.values(CHOICES).find((one) => one.effectId === effectId)?.gives ?? []
  )
  const sumOf = (name: keyof Poe2Attributes): number =>
    gives.reduce((sum, one) => sum + (one[name] ?? 0), 0)
  return { str: sumOf('str'), dex: sumOf('dex'), int: sumOf('int') }
}

/** After this long somebody who goes up no more levels may have taken what comes after the campaign. */
const SOON = 7 * 24 * 60 * 60 * 1000

/** The numbers people see that a bonus of the campaign moves. */
const SEEN = ['fire', 'cold', 'lightning', 'spirit'] as const satisfies readonly RewardedNumber[]
const isSeen = (number: string): boolean => SEEN.some((one) => one === number)

/** The bonuses of the campaign as the app knows them of this person: what they marked, and then what
 *  the game wrote. Those that are the same for everybody count once their act is behind, which the game
 *  tells, unless they answered that they did not take them all. One with a choice nobody told is not
 *  known. */
export function personRewards(
  { campaign, character }: ToldOfPerson,
  marks: LevelingMarks | null,
  today: number = Date.now()
): PersonRewards {
  const said = marks ?? NO_MARKS
  const person = {
    ...NOBODY,
    level: character?.level ?? null,
    act: campaign?.act ?? null,
    actNow: campaign?.actNow ?? null,
    rewards: new Set(campaign?.rewards),
    absent: new Set(campaign?.absent)
  }
  const { told, absent } = bonusesKnown(said, person)
  const { now, nowFrom } = whereOf(person, null)
  const isBehind = ({ act, options }: CampaignReward): boolean =>
    nowFrom === 'game' &&
    options.length === 0 &&
    act !== ENDGAME_ACT &&
    act < now &&
    !saidNotAll(said, { act })
  /** They read these in the game: nothing more was missing in them. Since then, only what comes after
   *  the campaign may have come. */
  const isSince = ({ level, at }: MatchedAt): boolean =>
    (person.level !== null && person.level > (level ?? 0)) || today - at >= SOON
  const isRead = ({ act }: CampaignReward, number: string): boolean => {
    const read = said.matched?.[number as MatchedNumber]
    return read !== undefined && !(act === ENDGAME_ACT && isSince(read))
  }
  let isAssumed = false
  let isOnlyRest = Object.keys(said.matched ?? {}).length > 0
  const has: TakenReward[] = []
  const left: Partial<Record<RewardedNumber, number>> = {}
  const from: NonNullable<PersonRewards['from']>[number][] = []
  for (const one of CAMPAIGN.rewards) {
    const { id, node, options } = one
    if (node === null || absent.has(id)) {
      continue
    }
    const effectId = CHOICES[`${id}/${said.options[bonusStep(id)] ?? ''}`]?.effectId ?? null
    if (told.has(id) && (options.length === 0 || effectId !== null)) {
      has.push({ node, effectId })
      continue
    }
    const most = mayGive(one)
    if (!told.has(id) && isBehind(one)) {
      has.push({ node, effectId: null })
      isAssumed ||= SEEN.some((number) => (most[number] ?? 0) > 0)
      continue
    }
    const gives = Object.entries(most).filter(
      ([number, amount]) => amount > 0 && !isRead(one, number)
    )
    isOnlyRest &&= one.act === ENDGAME_ACT || !gives.some(([number]) => isSeen(number))
    for (const [number, amount] of gives as [RewardedNumber, number][]) {
      left[number] = (left[number] ?? 0) + amount
    }
    if (gives.length > 0) {
      from.push({ level: one.level ?? ENDGAME_LEVEL, gives: Object.fromEntries(gives) })
    }
  }
  return {
    has,
    left,
    from,
    ...(isAssumed && { assumed: true as const }),
    ...(isOnlyRest && SEEN.some((number) => left[number]) && { isOnlyRest: true as const })
  }
}

/** Of somebody the app knows nothing of. */
export const NO_REWARDS_KNOWN: PersonRewards = personRewards({ character: null }, null)
