import type { Poe2CalculatedStats } from '../../../shared/poe2/engine'
import { NOBODY, whereOf } from '../../../shared/poe2/leveling'
import {
  bonusesFor,
  gameNumbersOf,
  manaAsKnown,
  matchAdded,
  waysToMeasure,
  type Matched,
  type SaidGame
} from '../../../shared/poe2/leveling/match-game'
import type { WeaponSet } from '../../../shared/poe2/live'
import type { LiveDesk } from './live-desk-type'
import type { personNow } from './person-now'
import type { Played } from './played'
import type { RewardsOf } from './rewards-known'

/** The game rounds each number, and so does the engine. */
const ROUNDING = 1
const MEASURED = ['mana', 'energyShield'] as const

const isSame = (said: number, shown: number | null): boolean =>
  shown !== null && Math.abs(said - shown) <= ROUNDING

/** Which bonuses of the campaign make the numbers of the app the ones the person reads in the game. Null
 *  when the numbers are of somebody else by now, or could not be worked out. */
export const matchGame =
  (of: {
    readonly desk: Pick<LiveDesk, 'state' | 'who'>
    readonly played: () => Promise<Played>
    readonly rewardsOf: RewardsOf
    readonly person: Pick<ReturnType<typeof personNow>, 'numbers' | 'numbersIf' | 'sayAttributes'>
  }) =>
  async (said: SaidGame, character: string, weaponSet: WeaponSet): Promise<Matched | null> => {
    const { desk, person } = of
    const isTheirs = (): boolean => {
      const who = desk.who()
      return who.is === 'character' && who.key === character
    }
    const shownNow = async (): Promise<Poe2CalculatedStats | null> => {
      const now = await person.numbers(weaponSet)
      return isTheirs() && now.status === 'calculated' ? now.stats : null
    }
    let stats = await shownNow()
    // Mana and damage lean on them: they go first.
    const { attributes } = said
    const now = stats?.attributes
    const isOther =
      attributes &&
      now &&
      (['str', 'dex', 'int'] as const).some((one) => attributes[one] !== now[one])
    if (stats && isOther) {
      stats = (await person.sayAttributes(attributes, character)) ? await shownNow() : null
    }
    if (!stats) {
      return null
    }
    const known = (await of.rewardsOf(await of.played()))()
    const { campaign, character: one } = desk.state()
    const { act = null, actNow = null } = campaign ?? {}
    const { now: reached } = whereOf({ ...NOBODY, level: one?.level ?? null, act, actNow }, null)
    const shown = gameNumbersOf(stats)
    const added = matchAdded(said, shown, known, reached)
    let { bonuses } = added
    const fits = [...added.fits]
    const asked = MEASURED.filter((number) => said[number] !== null && shown[number] !== null)
    fits.push(...asked.filter((number) => isSame(said[number]!, shown[number])))
    if (fits.includes('mana')) {
      bonuses = { ...bonuses, ...manaAsKnown(known) }
    }
    for (const way of waysToMeasure(known, reached)) {
      const open = asked.filter((number) => !fits.includes(number))
      if (open.length === 0) {
        break
      }
      const measured = await person.numbersIf(way, weaponSet)
      if (measured.status !== 'calculated' || !isTheirs()) {
        return null
      }
      const found = gameNumbersOf(measured.stats)
      for (const number of open.filter((name) => isSame(said[name]!, found[name]))) {
        fits.push(number)
        bonuses = { ...bonuses, ...bonusesFor(way, number) }
      }
    }
    return isTheirs()
      ? {
          bonuses,
          fits,
          unfit: [...added.unfit, ...asked.filter((number) => !fits.includes(number))]
        }
      : null
  }
