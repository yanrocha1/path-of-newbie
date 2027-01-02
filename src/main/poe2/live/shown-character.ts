import type { Poe2Build } from '../../../shared/poe2/build'
import { END_RESISTANCE_PENALTY } from '../../../shared/poe2/build/campaign-rewards'
import {
  CAMPAIGN,
  ENDGAME_ACT,
  NOBODY,
  penaltyOfArea,
  whereOf
} from '../../../shared/poe2/leveling'
import type { PointClues } from '../../../shared/poe2/leveling/points-purse'
import type { LiveOption, LiveState } from '../../../shared/poe2/live'
import { buildHasSets, MOST_SLOTS } from '../../../shared/poe2/live/weapon-sets'
import { mostEverAt, mostShownAt } from '../../../shared/poe2/live/level-points'
import { takenFrom } from './build-start'
import type { LiveDesk } from './live-desk-type'
import type { LiveMemory } from './live-memory'
import { isoOf, optionOf, questionOf } from './log-events'
import type { WhoPlays } from './own-pieces'
import { ownerOfBuild } from './piece-piles'
import type { PassivePoints } from './passive-points'
import {
  actBySigns,
  isPointReward,
  pointsBySigns,
  trialsBySigns,
  visitsBySigns
} from './point-rewards'
import type { Rebuilt, RebuiltCharacter } from './rebuilt'
import { roomsOf } from './rooms-of-sets'
import { countNow, treePointsOf } from './said-count'
import { withSets } from './set-costs'

/** The one shown first, then the last played. */
export function optionsOf({ characters, current }: Rebuilt): LiveOption[] {
  const isShown = ({ key }: { key: string }): number => Number(key === current)
  return characters
    .toSorted((a, b) => isShown(b) - isShown(a) || b.at.localeCompare(a.at))
    .map((one) => {
      const playedAt = isoOf(one.at)
      return { ...optionOf(one), ...(playedAt ? { playedAt } : {}) }
    })
}

/** More than fits the level was not all told: some of it is of another, or was given back unseen. */
const hasTooMany = (one: RebuiltCharacter, points: PassivePoints): boolean =>
  one.level !== null && (one.marked?.read ?? treePointsOf(one, points)) > mostShownAt(one.level)

/** The points of a character for everybody who asks: the screens, the engine and the copied item. */
export const takenNow = (
  one: RebuiltCharacter,
  points: PassivePoints,
  build: Poe2Build | null,
  said: number | null
): readonly number[] | null =>
  one.missing === 'beginning' ? takenFrom(build, points, one, said) : one.taken

/** What the log told of this character, whole, with what the person marked: nothing here is supposed
 *  from a build. */
export function toldPoints(
  now: Rebuilt | null,
  points: PassivePoints,
  character: string
): { readonly taken: readonly number[]; readonly points: PassivePoints } | null {
  const one = now?.characters.find(({ key }) => key === character)
  return one && one.missing === null && !hasTooMany(one, points)
    ? { taken: one.taken, points }
    : null
}

/** The same of any of them, in play or not. */
export function toldCampaign(
  now: Rebuilt | null,
  signs: LiveMemory['signs'],
  character: string
): LiveState['campaign'] {
  const one = now?.characters.find(({ key }) => key === character)
  return now && one ? campaignOf(now, one, signs) : undefined
}

/** How far the character got, with the rewards by our own ids: the game's have names in them. */
function campaignOf(
  { reached, lostPlaces }: Rebuilt,
  { key, missing }: RebuiltCharacter,
  known: LiveMemory['signs']
): LiveState['campaign'] {
  const found = reached.get(key)
  const signs = found?.signs ?? []
  const trials = trialsBySigns(signs)
  const isCut = missing !== null || known?.isWhole === false
  const { taken: points, absent } = pointsBySigns(signs, {
    isCut,
    act: found?.act ?? null,
    lost: lostPlaces
  })
  const isTaken = ({ id, logId }: (typeof CAMPAIGN.rewards)[number]): boolean =>
    points.includes(id) || (logId !== null && found?.rewards.includes(logId) === true)
  // The game has the names of these bonuses, and most logs never write one: only where it wrote some is
  // another known to lack. One with no line of its own never is.
  const writesThem = (found?.rewards.length ?? 0) > 0
  const isAbsent = (one: (typeof CAMPAIGN.rewards)[number]): boolean =>
    isPointReward(one.id)
      ? absent.includes(one.id)
      : writesThem && one.logId !== null && !isTaken(one)
  return (
    found && {
      act: actBySigns(signs, found.act),
      actNow: found.actNow,
      area: found.area,
      rewards: CAMPAIGN.rewards.filter(isTaken).map(({ id }) => id),
      ...(!isCut && {
        absent: CAMPAIGN.rewards.filter(isAbsent).map(({ id }) => id)
      }),
      ...(trials > 0 && { trials })
    }
  )
}

/** What may have brought points the log does not tell of, or left some to spend. */
function cluesOf(
  now: Rebuilt,
  { key, fell, missing }: RebuiltCharacter,
  known: LiveMemory['signs']
): PointClues {
  const found = now.reached.get(key)
  const signs = found?.signs ?? []
  const here = known?.area ?? null
  // Until it is told who is played, that place may be of another: only one of theirs counts.
  const isTheirs = signs.findLast(({ is }) => is === 'place')?.area === here
  const at = { area: now.isToldNow || isTheirs ? here : null, lost: now.lostPlaces }
  const isCut = missing !== null || known?.isWhole === false
  const { going } = pointsBySigns(signs, { ...at, isCut, act: found?.act ?? null })
  return {
    been: visitsBySigns(signs, at),
    ...(going.length > 0 && { going }),
    ...(fell && { fell })
  }
}

/** What was marked by hand went in nobody knows when. */
function enteredOf({ enteredAt = {}, marked }: RebuiltCharacter, taken: readonly number[]) {
  const byHand = new Set(marked?.taken)
  const told = taken.flatMap((id) => {
    const level = byHand.has(id) ? undefined : enteredAt[id]
    return level === undefined ? [] : [[id, level] as const]
  })
  return told.length > 0 ? Object.fromEntries(told) : undefined
}

/** A piece of the points missing takes nothing from what the campaign gave, where every level is told or
 *  there is nothing more to be given. */
function placesRead(
  { setsGiven }: Rebuilt,
  { key, missing, isFollowed }: RebuiltCharacter
): number | undefined {
  const given = setsGiven.get(key)
  const isWhole = missing === null || (missing === 'middle' && (isFollowed || given === MOST_SLOTS))
  return isWhole ? given : undefined
}

/** One point of the levels puts at most one in each set. With so many points told that even all of the
 *  levels need every place of both sets, none is left; `every` counts each point once. */
function areSetsFull(
  one: RebuiltCharacter,
  places: number | undefined,
  said: number | null,
  every: PassivePoints
): boolean {
  return (
    places !== undefined &&
    places > 0 &&
    one.level !== null &&
    one.missing === null &&
    one.marked === undefined &&
    said === null &&
    treePointsOf(one, every) - mostEverAt(one.level) >= places
  )
}

/** What the screens hear of the character being played, and of the others. */
export function shownPart(
  now: Rebuilt,
  every: PassivePoints,
  { counts, rooms: kept, signs }: Pick<LiveMemory, 'counts' | 'rooms' | 'signs'>,
  build: Poe2Build | null
): Partial<LiveState> {
  const { characters, current: key, doubt, isToldNow } = now
  const current = characters.find((one) => one.key === key)
  if (!current) {
    // The one there was is gone, and nothing told yet who is played now.
    return { characters: optionsOf(now) }
  }
  const { level, className, missing } = current
  const points = withSets(every, build, level, current.enteredAt)
  const said = countNow(current, counts?.[current.key], points)
  const taken = takenNow(current, points, build, said)
  const campaign = campaignOf(now, current, signs)
  const rooms = roomsOf(current, kept?.[current.key])
  const setPlaces = placesRead(now, current)
  const entered = build && buildHasSets(build) && taken ? enteredOf(current, taken) : undefined
  const isTooMany = missing === null && hasTooMany(current, points)
  return {
    character: {
      level,
      taken,
      source: missing === 'beginning' && taken ? 'build-file' : 'game-log',
      at: isoOf(current.at),
      ...(said !== null && { said }),
      ...(rooms && { rooms }),
      ...(setPlaces !== undefined && { setPlaces }),
      ...(areSetsFull(current, setPlaces, said, every) && { setsFull: true }),
      ...(entered && { enteredAt: entered }),
      ...(current.marked && { marked: current.marked })
    },
    className,
    ...(campaign && { campaign }),
    clues: cluesOf(now, current, signs),
    missing: isTooMany ? 'middle' : missing,
    question: doubt && questionOf(doubt),
    characters: optionsOf(now),
    ...(!isToldNow && characters.length > 1 && { isSupposed: true })
  }
}

/** Whose the pieces the person keeps are: when the game is opened, the last one played, until it shows
 *  another. `isAsked`: the app is asking which character this is; who
 *  reached a level beside them is another question, of the same character. */
export function whoPlays(
  { on, isReading, characters, character, saidBuild }: LiveState,
  isAsked: boolean
): WhoPlays {
  const known = characters.map(({ id }) => id)
  const [key] = known
  if (!on || (!isReading && key === undefined)) {
    return { is: 'anyone' }
  }
  if (saidBuild !== undefined && character === null && !isReading) {
    // The person said it: none of those the game told of.
    return { is: 'character', key: ownerOfBuild(saidBuild), known }
  }
  return key === undefined || isReading || isAsked || character === null
    ? { is: 'unsure', known }
    : { is: 'character', key, known }
}

/** The game showed another character than the one before: the app goes along, and the person can go
 *  back. Not while it is still being asked. */
export function switchOf(before: string | undefined, now: Rebuilt | null): LiveState['switched'] {
  const to = now?.current
  const isKnown = now?.characters.some(({ key }) => key === before)
  return before !== undefined && isKnown && to && to !== before && !now.doubt
    ? { id: `${now.now}`, from: before, to }
    : undefined
}

/** What the elemental resistances lose where the character is; null when the game did not tell it. */
function penaltyOf({ character, campaign }: LiveState): number | null {
  const level = character?.level ?? null
  const { act = null, actNow = null, area = null } = campaign ?? {}
  const { nowFrom } = whereOf({ ...NOBODY, level, act, actNow }, null)
  if (nowFrom !== 'game' || act === null) {
    return null
  }
  return act === ENDGAME_ACT ? END_RESISTANCE_PENALTY : area === null ? null : penaltyOfArea(area)
}

export function ownOf(state: LiveState, points: PassivePoints | null): ReturnType<LiveDesk['own']> {
  const { character, className } = state
  return points && character?.level && character.taken
    ? {
        level: character.level,
        taken: character.taken,
        className,
        points,
        penalty: penaltyOf(state),
        ...(character.enteredAt && { enteredAt: character.enteredAt })
      }
    : null
}

const timeOf = (at: string | null | undefined): number => Date.parse((at && isoOf(at)) || '') || 0

export function vouchedAt(rebuilt: Rebuilt | null, character: string): number {
  const own = rebuilt?.characters.find(({ key }) => key === character)
  return Math.max(timeOf(own?.at), timeOf(rebuilt?.opened))
}
