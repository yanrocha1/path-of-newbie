import { expect, it, vi } from 'vitest'
import { personRewards } from '../../../shared/poe2/leveling/person-rewards'
import type { SaidGame } from '../../../shared/poe2/leveling/match-game'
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
  attributes: { str: 50, dex: 90, int: 140 }
}

function pretend() {
  let who = { is: 'character', key: 'ana' }
  let int = 140
  const numbersWith = (ways: Ways) => ({
    status: 'calculated',
    stats: {
      resources: {
        spirit: 158,
        mana: (ways['a4-mana'] === false ? 648 : 684) + (int - 140) * 2,
        energyShield: ways[DEFENCE] === 'one-defence' ? 3600 : 3000
      },
      attributes: { str: 50, dex: 90, int },
      resistances: { fire: resistance(75, 4), cold: resistance(60), lightning: resistance(61) }
    }
  })
  const numbersIf = vi.fn(async (ways: Ways) => numbersWith(ways))
  const sayAttributes = vi.fn(async (said: { int: number }) => {
    int = said.int
    return true
  })
  const match = matchGame({
    desk: { state: () => state, who: () => who } as never,
    played: async () => ({}) as never,
    rewardsOf: async () => () => personRewards(state as never, null),
    person: { numbers: async () => numbersWith({}), numbersIf, sayAttributes } as never
  })
  return {
    say: (said: Partial<SaidGame>) => match({ ...SAME, ...said }, 'ana', 1),
    numbersIf,
    sayAttributes,
    another: () => void (who = { is: 'character', key: 'bia' })
  }
}

it('asks the engine for nothing more when all is already the same', async () => {
  const { say, numbersIf, sayAttributes } = pretend()
  const found = await say({})
  expect(found?.unfit).toEqual([])
  expect(found?.fits).toEqual(
    expect.arrayContaining(['fire', 'cold', 'lightning', 'spirit', 'mana', 'energyShield'])
  )
  expect(numbersIf).not.toHaveBeenCalled()
  expect(sayAttributes).not.toHaveBeenCalled()
})

it('finds the choice of defence by the energy shield, and the bonus of mana they lack', async () => {
  const found = await pretend().say({ energyShield: 3600, mana: 648 })
  expect(found?.unfit).toEqual([])
  expect(found?.bonuses).toMatchObject({ [DEFENCE]: 'one-defence', 'a4-mana': false })
})

it('leaves the mana bonus alone when only the energy shield is another', async () => {
  const found = await pretend().say({ energyShield: 3600 })
  expect(found?.bonuses).toMatchObject({ [DEFENCE]: 'one-defence', 'a4-mana': true })
})

it('puts the attributes first, for the mana leans on them', async () => {
  const { say, sayAttributes, numbersIf } = pretend()
  const found = await say({ attributes: { str: 50, dex: 75, int: 155 }, mana: 714 })
  expect(sayAttributes).toHaveBeenCalledOnce()
  expect(found?.unfit).toEqual([])
  expect(numbersIf).not.toHaveBeenCalled()
})

it('says what no bonus explains, and marks nothing for it', async () => {
  const found = await pretend().say({ energyShield: 4321 })
  expect(found?.unfit).toEqual(['energyShield'])
  expect(found?.bonuses).not.toHaveProperty(DEFENCE)
})

it('keeps nothing when another character came in', async () => {
  const { say, another } = pretend()
  another()
  expect(await say({})).toBeNull()
})
