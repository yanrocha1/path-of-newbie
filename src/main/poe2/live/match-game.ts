import type { Poe2Attributes, Poe2CalculatedStats } from '../../../shared/poe2/engine'
import { MATCHED_NUMBERS, NOBODY, whereOf, type MatchedNumber } from '../../../shared/poe2/leveling'
import {
  ATTRIBUTE_NUMBERS,
  cappedIn,
  changesBonuses,
  manaAsKnown,
  matchAdded,
  matchMeasured,
  SAID_NUMBERS,
  shownGame,
  waysToMeasure,
  type FoundBonuses,
  type Matched,
  type MatchAnswer,
  type MatchPerson,
  type MatchRequest,
  type SaidBonuses,
  type SaidGame,
  type SaidNumber
} from '../../../shared/poe2/leveling/match-game'
import { isQuestion } from '../../../shared/poe2/leveling/match-ways'
import type { WeaponSet } from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import type { personNow } from './person-now'
import type { Played } from './played'
import type { RewardsOf } from './rewards-known'

/** The game rounds each number, and so does the engine. */
const ROUNDING = 1
const MEASURED = ['mana', 'energyShield'] as const

const isSame = (number: SaidNumber, said: SaidGame, shown: SaidGame): boolean => {
  const [mine, other] = [said[number], shown[number]]
  const room = number === 'mana' || number === 'energyShield' ? ROUNDING : 0
  return mine !== null && other !== null && Math.abs(mine - other) <= room
}

const isMatchedNumber = (number: SaidNumber): number is MatchedNumber =>
  MATCHED_NUMBERS.some((one) => one === number)

const attributesIn = ({ str, dex, int }: SaidGame): Poe2Attributes | null =>
  str === null || dex === null || int === null ? null : { str, dex, int }

/** What is to be kept, or what the window is to be told of first. */
export type MatchFound =
  | Exclude<MatchAnswer, false | { is: 'matched' }>
  | (Extract<MatchAnswer, { is: 'matched' }> & { readonly found: Matched })

/** Which bonuses of the campaign make the numbers of the app the ones the person reads in the game. Null
 *  when the numbers are of somebody else by now, or could not be worked out. Everything they typed is
 *  looked at again with those bonuses before anything is kept. */
export const matchGame =
  (of: {
    readonly desk: Pick<LiveDesk, 'state' | 'who'>
    readonly played: () => Promise<Played>
    readonly rewardsOf: RewardsOf
    readonly person: Pick<ReturnType<typeof personNow>, 'numbers' | 'numbersIf' | 'sayAttributes'>
  }) =>
  async (
    { said: typed, from, picks }: MatchRequest,
    marked: SaidBonuses,
    character: string,
    weaponSet: WeaponSet
  ): Promise<MatchFound | null> => {
    const { desk, person } = of
    const isTheirs = (): boolean => {
      const who = desk.who()
      return who.is === 'character' && who.key === character
    }
    const now = await person.numbers(weaponSet)
    if (!isTheirs() || now.status !== 'calculated') {
      return null
    }
    const shown = shownGame(now.stats)
    if (SAID_NUMBERS.some((number) => from[number] !== shown[number])) {
      return { is: 'moved', now: shown }
    }
    const capped = cappedIn(typed, now.stats)
    // The three are kept together: with one they do not know, none is taken for read in the game.
    const isPartial = attributesIn(typed) === null
    const aside = isPartial
      ? ATTRIBUTE_NUMBERS.filter((one) => typed[one] !== null && !isSame(one, typed, shown))
      : []
    const said: SaidGame = {
      ...typed,
      ...Object.fromEntries(capped.map((number) => [number, null])),
      ...(isPartial && { str: null, dex: null, int: null })
    }
    const attributes = attributesIn(said)
    const fixed = now.attributes?.fixed ?? null
    const isOther = ATTRIBUTE_NUMBERS.some((one) => attributes && !isSame(one, said, shown))
    if (isOther && !fixed) {
      return null
    }
    /** The attributes they typed, where the app would show others. */
    let read = isOther && attributes && fixed ? { said: attributes, fixed } : null
    const measure = async (bonuses: FoundBonuses): Promise<Poe2CalculatedStats | null> => {
      const measured = await person.numbersIf(bonuses, weaponSet, read)
      return isTheirs() && measured.status === 'calculated' ? measured.stats : null
    }

    const known = (await of.rewardsOf(await of.played()))()
    const { campaign, character: one } = desk.state()
    const { act = null, actNow = null, rewards = [] } = campaign ?? {}
    const { now: reached } = whereOf({ ...NOBODY, level: one?.level ?? null, act, actNow }, null)
    const byGame = Object.fromEntries(rewards.map((id) => [id, true]))
    const who: MatchPerson = {
      known,
      act: reached,
      said: { ...marked, byHand: { ...byGame, ...marked.byHand } },
      picks
    }
    const added = matchAdded(said, shown, who)
    if (isQuestion(added)) {
      return { is: 'ask', question: added }
    }
    let { bonuses } = added
    const fits = [...added.fits]
    const unfit: SaidNumber[] = [...aside, ...added.unfit]

    // Mana and damage lean on the attributes: they go first.
    const start = read ? await measure({}) : now.stats
    if (!start) {
      return null
    }
    const asked = MEASURED.filter((number) => said[number] !== null && shown[number] !== null)
    const open = new Set(asked.filter((number) => !isSame(number, said, shownGame(start))))
    fits.push(...asked.filter((number) => !open.has(number)))
    if (fits.includes('mana')) {
      bonuses = { ...bonuses, ...manaAsKnown(known) }
    }
    for (const way of open.size > 0 ? waysToMeasure(who) : []) {
      const stats = open.size > 0 ? await measure(way) : start
      if (!stats) {
        return null
      }
      for (const number of [...open].filter((name) => isSame(name, said, shownGame(stats)))) {
        const found = matchMeasured(number, way, who)
        if (isQuestion(found)) {
          return { is: 'ask', question: found }
        }
        open.delete(number)
        fits.push(...found.fits)
        unfit.push(...found.unfit)
        bonuses = { ...bonuses, ...found.bonuses }
      }
    }
    unfit.push(...open)

    const isChanged = changesBonuses(known, bonuses)
    let end = isChanged ? await measure(bonuses) : start
    if (end && !read && attributes && fixed) {
      const after = shownGame(end)
      if (ATTRIBUTE_NUMBERS.some((number) => !isSame(number, said, after))) {
        // A bonus that gave some of them is another one now, and what they read stays.
        read = { said: attributes, fixed }
        end = await measure(bonuses)
      }
    }
    if (!end) {
      return null
    }
    const after = shownGame(end)
    const broken = SAID_NUMBERS.filter(
      (number) =>
        said[number] !== null &&
        !isSame(number, said, after) &&
        (isSame(number, said, shown) || fits.some((fit) => fit === number))
    )
    if (broken.length > 0) {
      const still: readonly SaidNumber[] = SAID_NUMBERS.filter(
        (number) =>
          aside.some((one) => one === number) ||
          (said[number] !== null && (broken.includes(number) || !isSame(number, said, shown)))
      )
      const found = { bonuses: {}, fits: [], unfit: still.filter(isMatchedNumber) }
      return { is: 'matched', unfit: still, capped, now: shown, found }
    }
    if (read && !(await person.sayAttributes(read.said, character, weaponSet))) {
      return null
    }
    return isTheirs()
      ? {
          is: 'matched',
          unfit,
          capped,
          now: after,
          found: { bonuses, fits, unfit: unfit.filter(isMatchedNumber) }
        }
      : null
  }
