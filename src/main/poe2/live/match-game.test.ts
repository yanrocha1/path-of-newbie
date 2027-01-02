import { expect, it, vi } from 'vitest'
import { NO_MARKS } from '../../../shared/poe2/leveling'
import { rewardOf } from '../../../shared/poe2/leveling/match-ways'
import { personRewards } from '../../../shared/poe2/leveling/person-rewards'
import {
  withBonuses,
  type FoundBonuses,
  type SaidGame
} from '../../../shared/poe2/leveling/match-game'
import { matchGame } from './match-game'

/** An invented character in the maps, and what the engine would say of them with each bonus. */
const state = {
  campaign: { act: 7, actNow: 7, area: 70, rewards: [] },
  character: { level: 88 }
} as const
const DEFENCE = 'a4-licao'
type Ways = Readonly<Record<string, string | boolean>>
const resistance = (value: number, overCap = 0) => ({ value, overCap, max: 75 })
const SAME: SaidGame = {
  fire: 79,
  cold: 60,
  lightning: 61,
  spirit: 158,
  mana: 684,
  energyShield: 3000,
  str: 50,
  dex: 90,
  int: 140
}
const NODE = { strength: 28411, fire: 47471 }

function pretend({
  byHand = {},
  cold = 60,
  shieldOfFire = 0
}: { byHand?: FoundBonuses; cold?: number; shieldOfFire?: number } = {}) {
  let who = { is: 'character', key: 'ana' }
  let now = { cold, int: 140 }
  const marks = {
    ...NO_MARKS,
    steps: Object.fromEntries(
      Object.entries(byHand).map(([id, one]) => [`bonus/${id}`, one !== false])
    ),
    options: Object.fromEntries(
      Object.entries(byHand).flatMap(([id, one]) =>
        typeof one === 'string' ? [[`bonus/${id}`, one]] : []
      )
    )
  }
  const known = personRewards(state as never, marks)
  const numbersWith = (ways: Ways, int = now.int, isRead = false) => {
    const { has } = withBonuses(known, ways)
    const gives = (id: string): boolean => has.some(({ node }) => node === rewardOf(id).node)
    const chose = (effect: number): boolean => has.some(({ effectId }) => effectId === effect)
    const every = gives('fim-res') ? 5 : 0
    const fire = 69 + (gives('a3-fogo') ? 10 : 0) + (chose(NODE.fire) ? 5 : 0) + every
    const strength = !isRead && 'a4-tat-fogo' in byHand && !chose(NODE.strength) ? 45 : 50
    return {
      status: 'calculated',
      stats: {
        resources: {
          spirit: 58 + (gives('a1-spirit') ? 30 : 0) + (gives('a3-spirit') ? 30 : 0) + 40,
          mana: (gives('a4-mana') ? 684 : 648) + (int - 140) * 2,
          energyShield: (chose(53541) ? 3600 : 3000) + (chose(NODE.fire) ? shieldOfFire : 0)
        },
        attributes: { str: strength, dex: 90, int },
        resistances: {
          fire: resistance(Math.min(75, fire), Math.max(0, fire - 75)),
          cold: resistance(now.cold + (gives('a1-frio') ? 0 : -10) + every),
          lightning: resistance(61 + (gives('a2-raio') ? 0 : -10) + every)
        }
      },
      attributes: { free: 0, fixed: { str: 50, dex: 90, int: 100 }, said: false }
    }
  }
  type Typed = { said: { int: number } } | null
  const numbersIf = vi.fn(async (ways: Ways, _set: number, typed: Typed) =>
    numbersWith(ways, typed?.said.int, typed !== null)
  )
  const sayAttributes = vi.fn(async (_said: unknown) => true)
  const match = matchGame({
    desk: { state: () => state, who: () => who } as never,
    played: async () => ({}) as never,
    rewardsOf: async () => () => known,
    person: { numbers: async () => numbersWith({}), numbersIf, sayAttributes } as never
  })
  const said = { byHand, byMatch: {} }
  const from = { ...SAME, cold }
  const say = (typed: Partial<SaidGame>, picks: readonly string[] = []) =>
    match({ said: { ...from, ...typed }, from, picks }, said, 'ana', 1)
  return {
    say,
    /** What is kept. */
    found: async (typed: Partial<SaidGame>, picks?: readonly string[]) => {
      const answer = await say(typed, picks)
      if (answer?.is !== 'matched') {
        throw new Error(JSON.stringify(answer))
      }
      return { ...answer.found, unfit: answer.unfit, capped: answer.capped }
    },
    numbersIf,
    sayAttributes,
    wears: (more: Partial<typeof now>) => void (now = { ...now, ...more }),
    another: () => void (who = { is: 'character', key: 'bia' })
  }
}

it('asks the engine for nothing more when all is already the same', async () => {
  const { found, numbersIf, sayAttributes } = pretend()
  const { unfit, fits } = await found({})
  expect(unfit).toEqual([])
  expect(fits).toEqual(
    expect.arrayContaining(['fire', 'cold', 'lightning', 'spirit', 'mana', 'energyShield'])
  )
  expect(numbersIf).not.toHaveBeenCalled()
  expect(sayAttributes).not.toHaveBeenCalled()
})

it('finds the choice of defence by the energy shield, and the bonus of mana they lack', async () => {
  const typed = { energyShield: 3600, mana: 648 }
  const { say, found } = pretend()
  const first = await say(typed)
  const question = first?.is === 'ask' ? first.question : null
  expect(question?.why).toBe('missed')
  const { unfit, bonuses } = await found(typed, [question!.options[0]!.key])
  expect(unfit).toEqual([])
  expect(bonuses).toMatchObject({ [DEFENCE]: 'one-defence', 'a4-mana': false })
})

it('leaves the mana bonus alone when only the energy shield is another', async () => {
  const { bonuses } = await pretend().found({ energyShield: 3600 })
  expect(bonuses).toMatchObject({ [DEFENCE]: 'one-defence', 'a4-mana': true })
})

it('puts the attributes first, for the mana leans on them', async () => {
  const { found, sayAttributes } = pretend()
  expect((await found({ int: 155, mana: 714 })).unfit).toEqual([])
  expect(sayAttributes).toHaveBeenCalledExactlyOnceWith({ str: 50, dex: 90, int: 155 }, 'ana', 1)
})

it('says what no bonus explains, and marks nothing for it', async () => {
  const { unfit, bonuses } = await pretend().found({ energyShield: 4321 })
  expect(unfit).toEqual(['energyShield'])
  expect(bonuses).not.toHaveProperty(DEFENCE)
})

it('keeps nothing when another character came in', async () => {
  const { say, another } = pretend()
  another()
  expect(await say({})).toBeNull()
})

it('concludes nothing of a resistance when they typed its cap and the app is over it', async () => {
  const { bonuses, fits, unfit, capped } = await pretend().found({ fire: 75 })
  expect(capped).toEqual(['fire'])
  expect([fits.includes('fire'), 'a3-fogo' in bonuses, 'a4-tat-fogo' in bonuses]).toEqual([
    false,
    false,
    false
  ])
  // The others go on.
  expect([fits.includes('cold'), unfit]).toEqual([true, []])
})

it('works nothing out with numbers of before, and says the ones of now', async () => {
  const { say, wears, sayAttributes } = pretend()
  wears({ cold: 70 })
  // They did not touch the cold: the game shows 70 too.
  expect(await say({ int: 155 })).toMatchObject({ is: 'moved', now: { cold: 70, fire: 79 } })
  expect(sayAttributes).not.toHaveBeenCalled()
})

it('keeps nothing while it waits for the person to say which bonuses are theirs', async () => {
  const { say, found, sayAttributes } = pretend()
  const typed = { fire: 84, cold: 65, lightning: 66, int: 155, mana: 714 }
  const answer = await say(typed)
  if (answer?.is !== 'ask') {
    throw new Error('not asked')
  }
  expect(sayAttributes).not.toHaveBeenCalled()
  const { options } = answer.question
  const after = options.find(({ bonuses }) => bonuses?.['fim-res'])!
  expect((await found(typed, [after.key])).bonuses['fim-res']).toBe(true)
  expect(sayAttributes).toHaveBeenCalledOnce()
})

it('asks before it changes what they marked, and then keeps the strength they read', async () => {
  const { say, found, sayAttributes } = pretend({ byHand: { 'a4-tat-fogo': 'strength' } })
  const answer = await say({ fire: 84 })
  if (answer?.is !== 'ask') {
    throw new Error('not asked')
  }
  const [change, leave] = answer.question.options.map(({ key }) => key)
  const left = await found({ fire: 84 }, [leave!])
  expect([left.unfit, left.bonuses['a4-tat-fogo']]).toEqual([['fire'], undefined])
  expect(sayAttributes).not.toHaveBeenCalled()
  // Without the bonus the app would take 5 from the strength, which was already the same.
  const changed = await found({ fire: 84 }, [change!])
  expect([changed.unfit, changed.bonuses['a4-tat-fogo']]).toEqual([[], 'fire'])
  expect(sayAttributes).toHaveBeenCalledWith({ str: 50, dex: 90, int: 140 }, 'ana', 1)
})

it('keeps nothing when a number that was already the same would no longer be', async () => {
  const { found, sayAttributes } = pretend({ shieldOfFire: 200 })
  const { bonuses, fits, unfit } = await found({ fire: 84 })
  expect([bonuses, fits]).toEqual([{}, []])
  expect(unfit).toEqual(['fire', 'energyShield'])
  // Nor for the attributes: the mana leans on them.
  expect((await found({ int: 155 })).unfit).toEqual(['int', 'mana'])
  expect(sayAttributes).not.toHaveBeenCalled()
})

it('leaves out what they do not know', async () => {
  const { found, sayAttributes } = pretend()
  const { fits, unfit, bonuses } = await found({ fire: null, mana: null, str: null })
  expect([fits.includes('fire'), fits.includes('mana'), unfit]).toEqual([false, false, []])
  expect('a3-fogo' in bonuses || 'a4-mana' in bonuses).toBe(false)
  // The ones it has for the others were never read in the game: another one alone is not kept.
  expect((await found({ str: null, dex: null, int: 155 })).unfit).toEqual(['int'])
  expect(sayAttributes).not.toHaveBeenCalled()
})
