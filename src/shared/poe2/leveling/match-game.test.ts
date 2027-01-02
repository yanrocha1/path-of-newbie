import { describe, expect, it } from 'vitest'
import { marksIn, NO_MARKS } from './leveling-saved'
import { matchAdded, waysToMeasure, withBonuses, withMatched, type GameNumbers } from './match-game'
import { personRewards } from './person-rewards'

/** An invented character in the maps: what the app adds up with the fixed bonuses of the campaign. */
const IN_MAPS = { campaign: { act: 7, actNow: 7, area: 70, rewards: [] }, character: null } as const
const SHOWN: GameNumbers = {
  fire: 50,
  cold: 41,
  lightning: 62,
  spirit: 130,
  mana: 400,
  energyShield: 3000
}
const known = personRewards(IN_MAPS, null)
const match = (said: Partial<GameNumbers>, of = known) =>
  matchAdded({ ...SHOWN, ...said }, SHOWN, of, 7)
const giftOf = (said: Partial<GameNumbers>) =>
  personRewards(IN_MAPS, withMatched(NO_MARKS, match(said)))

describe('the numbers of the game', () => {
  it('confirm the fixed bonuses when they are already the same', () => {
    const { bonuses, unfit } = match({})
    expect(unfit).toEqual([])
    expect(bonuses).toEqual({
      'a1-frio': true,
      'a2-raio': true,
      'a3-fogo': true,
      'a1-spirit': true,
      'a3-spirit': true,
      'a5-spirit': true
    })
    const after = giftOf({})
    expect(after.assumed).toBeUndefined()
    // Nothing more is missing in what they read.
    expect(['fire', 'cold', 'lightning', 'spirit'].filter((id) => id in after.left)).toEqual([])
  })

  it('say which choice was of a resistance', () => {
    expect(match({ fire: 55, cold: 46, lightning: 67 }).bonuses).toMatchObject({
      'a4-tat-fogo': 'fire',
      'a4-tat-frio': 'cold',
      'a4-tat-raio': 'lightning'
    })
    const one = match({ cold: 46 }).bonuses
    expect(one['a4-tat-frio']).toBe('cold')
    expect('a4-tat-fogo' in one || 'fim-res' in one).toBe(false)
  })

  it('tell the bonus of after the campaign only when the others do not explain them', () => {
    expect(match({ fire: 60, cold: 51, lightning: 72 }).bonuses).toMatchObject({
      'a4-tat-fogo': 'fire',
      'a4-tat-frio': 'cold',
      'a4-tat-raio': 'lightning',
      'fim-res': true
    })
    expect(match({ spirit: 140 }).bonuses['fim-spirit']).toBe(true)
  })

  it('take out a bonus the person did not pick up', () => {
    const { bonuses, unfit } = match({ fire: 40, spirit: 90 })
    expect(unfit).toEqual([])
    expect(bonuses).toMatchObject({ 'a3-fogo': false, 'a5-spirit': false, 'a1-spirit': true })
    const nodes = giftOf({ fire: 40, spirit: 90 }).has.map(({ node }) => node)
    expect(nodes).not.toContain(49123)
    expect(nodes).not.toContain(55625)
  })

  it('invent nothing where no bonus makes up the difference', () => {
    const { bonuses, fits, unfit } = match({ fire: 53, cold: 46, spirit: 137 })
    expect(unfit).toEqual(['fire', 'spirit'])
    expect(fits).toEqual(['cold', 'lightning'])
    expect('a3-fogo' in bonuses || 'a1-spirit' in bonuses).toBe(false)
    // What did not fit stays as it was: counted, and not confirmed.
    expect(giftOf({ fire: 53, cold: 46, spirit: 137 }).assumed).toBe(true)
  })

  it('can be told again, over what was said before', () => {
    const first = withMatched(NO_MARKS, match({ cold: 46 }))
    const now = personRewards(IN_MAPS, first)
    const shown = { ...SHOWN, cold: 46 }
    const back = withMatched(first, matchAdded({ ...shown, cold: 41 }, shown, now, 7))
    expect(back.options).toEqual({})
    expect(personRewards(IN_MAPS, back).has).toEqual(giftOf({}).has)
  })

  it('stay with the marks of the character', () => {
    const marks = withMatched(NO_MARKS, match({ cold: 46 }))
    expect(marksIn(JSON.parse(JSON.stringify(marks)))).toEqual(marks)
    expect(marks.matched).toEqual(['fire', 'cold', 'lightning', 'spirit'])
  })
})

it('measures mana and energy shield with the other bonuses that move them', () => {
  const ways = waysToMeasure(known, 7)
  expect(ways).toEqual([
    { 'a4-mana': false, 'a4-licao': 'one-defence' },
    { 'a4-mana': true, 'fim-vida': true, 'a4-licao': 'one-defence' }
  ])
  const defence = withBonuses(known, ways[1]!).has.find(({ node }) => node === 61963)
  expect(defence?.effectId).toBe(53541)
  // Nobody in the second act has a bonus of the fourth.
  const early = personRewards({ ...IN_MAPS, campaign: { ...IN_MAPS.campaign, act: 2 } }, null)
  expect(waysToMeasure(early, 2)).toEqual([])
})
