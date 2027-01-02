import { describe, expect, it } from 'vitest'
import { marksIn, NO_MARKS, withAllTaken, withoutYesOf } from './leveling-saved'
import {
  matchAdded,
  matchMeasured,
  saidBonuses,
  waysToMeasure,
  withBonuses,
  withMatched,
  type GameNumbers,
  type MatchPerson,
  type SaidBonuses
} from './match-game'
import { isQuestion, type FoundBonuses, type MatchQuestion, type Way } from './match-ways'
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
const NOW = { level: 80, at: Date.now() }
const UNSAID: SaidBonuses = { byHand: {}, byMatch: {} }
const byHand = (marked: FoundBonuses): SaidBonuses => ({ ...UNSAID, byHand: marked })
const who = (more: Partial<MatchPerson> = {}): MatchPerson => ({
  known,
  act: 7,
  said: UNSAID,
  picks: [],
  ...more
})
const answer = (said: Partial<GameNumbers>, more: Partial<MatchPerson> = {}) =>
  matchAdded({ ...SHOWN, ...said }, SHOWN, who(more))
function match(said: Partial<GameNumbers>, more: Partial<MatchPerson> = {}): Way {
  const found = answer(said, more)
  if (isQuestion(found)) {
    throw new Error(`asked ${JSON.stringify(found)}`)
  }
  return found
}
function asked(said: Partial<GameNumbers>, more: Partial<MatchPerson> = {}): MatchQuestion {
  const found = answer(said, more)
  if (!isQuestion(found)) {
    throw new Error(`not asked ${JSON.stringify(found)}`)
  }
  return found
}
const giftOf = (said: Partial<GameNumbers>) =>
  personRewards(IN_MAPS, withMatched(NO_MARKS, match(said), NOW))
const ALL_FIVE = { fire: 55, cold: 46, lightning: 67 }
const THREE = { 'a4-tat-fogo': 'fire', 'a4-tat-frio': 'cold', 'a4-tat-raio': 'lightning' }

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
    expect(match({ fire: 55, cold: 46 }).bonuses).toMatchObject({
      'a4-tat-fogo': 'fire',
      'a4-tat-frio': 'cold'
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

  it('take out a bonus of everybody only when the person says that they lack it', () => {
    const typed = { fire: 40, spirit: 90 }
    const fire = asked(typed)
    expect(fire.why).toBe('missed')
    expect(fire.options.map(({ bonuses }) => bonuses)).toEqual([{ 'a3-fogo': false }, null])
    const spirit = asked(typed, { picks: [fire.options[0]!.key] })
    expect(spirit.options.map(({ bonuses }) => bonuses)).toEqual([{ 'a5-spirit': false }, null])
    const lacking = match(typed, { picks: [fire, spirit].map(({ options }) => options[0]!.key) })
    expect(lacking).toMatchObject({ unfit: [], bonuses: { 'a1-spirit': true } })
    const nodes = personRewards(IN_MAPS, withMatched(NO_MARKS, lacking, NOW)).has.map(
      ({ node }) => node
    )
    expect(nodes).not.toContain(49123)
    expect(nodes).not.toContain(55625)
    // They lack none: then it is of something the app does not know.
    const none = match(typed, { picks: [fire, spirit].map(({ options }) => options[1]!.key) })
    expect(none.unfit).toEqual(['fire', 'spirit'])
    expect('a3-fogo' in none.bonuses || 'a5-spirit' in none.bonuses).toBe(false)
  })

  it('never say by themselves that two bonuses are lacking because one piece was not read', () => {
    for (const number of ['fire', 'cold', 'lightning'] as const) {
      const typed = { [number]: SHOWN[number]! + 10 }
      const { why, options } = asked(typed)
      expect(why).toBe('missed')
      const { unfit, bonuses } = match(typed, { picks: [options.at(-1)!.key] })
      expect(unfit).toEqual([number])
      expect(Object.values(bonuses)).not.toContain(false)
      expect('fim-res' in bonuses).toBe(false)
    }
  })

  it('tell of no bonus lacking when the app was counting none', () => {
    const no = withAllTaken(NO_MARKS, 80, false)
    const mine = { known: personRewards(IN_MAPS, no) }
    expect(match({}, mine)).toMatchObject({ bonuses: {}, unfit: [] })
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
    const first = withMatched(NO_MARKS, match({ cold: 46 }), NOW)
    const now = personRewards(IN_MAPS, first)
    const shown = { ...SHOWN, cold: 46 }
    const again = who({ known: now, said: saidBonuses(first) })
    const found = matchAdded({ ...shown, cold: 41 }, shown, again) as Way
    const back = withMatched(first, found, NOW)
    expect(back.options).toEqual({})
    expect(personRewards(IN_MAPS, back).has).toEqual(giftOf({}).has)
  })

  it('stay with the marks of the character', () => {
    const marks = withMatched(NO_MARKS, match({ cold: 46 }), NOW)
    expect(marksIn(JSON.parse(JSON.stringify(marks)))).toEqual(marks)
    expect(marks.matched).toEqual({ fire: NOW, cold: NOW, lightning: NOW, spirit: NOW })
  })
})

it('has the level of each number, and none for one that did not fit', () => {
  const first = withMatched(NO_MARKS, { bonuses: {}, fits: ['fire', 'spirit'], unfit: [] }, NOW)
  const later = { level: 90, at: NOW.at + 1 }
  const fire = withMatched(first, { bonuses: {}, fits: ['fire'], unfit: [] }, later)
  expect(fire.matched).toEqual({ fire: later, spirit: NOW })
  const wrong = withMatched(fire, { bonuses: {}, fits: [], unfit: ['spirit'] }, later)
  expect(wrong.matched).toEqual({ fire: later })
})

describe('what only the person knows', () => {
  it('asks which bonuses they have when more than one combination fits, and keeps nothing yet', () => {
    const { why, options } = asked(ALL_FIVE)
    expect(why).toBe('which')
    expect(options.map(({ bonuses }) => bonuses)).toEqual(
      expect.arrayContaining([THREE, { 'fim-res': true }])
    )
    expect(options).toHaveLength(2)
    for (const { key, bonuses } of options) {
      expect(match(ALL_FIVE, { picks: [key] }).bonuses).toMatchObject(bonuses!)
    }
    // Three bonuses of Spirit may be the one they lack.
    expect(asked({ spirit: 100 }).options.map(({ bonuses }) => bonuses)).toEqual(
      expect.arrayContaining([
        { 'a1-spirit': false },
        { 'a3-spirit': false },
        { 'a5-spirit': false, 'fim-spirit': true },
        null
      ])
    )
  })

  it('does not ask again what was answered, while the numbers are the same', () => {
    const pick = asked(ALL_FIVE).options.find(({ bonuses }) => bonuses!['fim-res'])!
    const marks = withMatched(NO_MARKS, match(ALL_FIVE, { picks: [pick.key] }), NOW)
    const shown = { ...SHOWN, ...ALL_FIVE }
    const again = who({ known: personRewards(IN_MAPS, marks), said: saidBonuses(marks) })
    expect(matchAdded(shown, shown, again)).toMatchObject({ bonuses: { 'fim-res': true } })
  })

  it('goes by what they marked by hand, where that leaves one combination', () => {
    const marked = {
      'a4-tat-fogo': 'strength',
      'a4-tat-frio': 'intelligence',
      'a4-tat-raio': 'dexterity'
    }
    const { bonuses, unfit } = match(ALL_FIVE, { said: byHand(marked) })
    expect(unfit).toEqual([])
    expect(bonuses['fim-res']).toBe(true)
    expect(Object.keys(bonuses).filter((id) => id.startsWith('a4-tat'))).toEqual([])
  })

  it('changes nothing marked by hand without asking, and may leave it', () => {
    const more = { said: byHand({ 'a3-fogo': true, 'a4-tat-frio': 'intelligence' }) }
    const { why, options } = asked({ fire: 40, cold: 46 }, more)
    expect(why).toBe('marked')
    expect(options.map(({ bonuses }) => bonuses)).toEqual([
      { 'a3-fogo': false, 'a4-tat-frio': 'cold' },
      null
    ])
    const [change, leave] = options.map(({ key }) =>
      match({ fire: 40, cold: 46 }, { ...more, picks: [key] })
    )
    expect(change).toMatchObject({
      bonuses: { 'a3-fogo': false, 'a4-tat-frio': 'cold' },
      unfit: []
    })
    expect(leave).toMatchObject({ unfit: ['fire', 'cold'] })
    expect('a3-fogo' in leave!.bonuses || 'a4-tat-frio' in leave!.bonuses).toBe(false)
  })

  it('asks before the mana or the energy shield changes what they marked', () => {
    const more = { said: byHand({ 'a4-licao': 'mixed-defence', 'a4-mana': true }) }
    const [way] = waysToMeasure(who(more))
    for (const number of ['mana', 'energyShield'] as const) {
      const found = matchMeasured(number, way!, who(more))
      expect(isQuestion(found) && found.why).toBe('marked')
    }
    const lacks = matchMeasured('mana', way!, who())
    expect(isQuestion(lacks) && lacks.why).toBe('missed')
  })

  it('tells its own marks from those made by hand', () => {
    const marks = withMatched(
      { ...NO_MARKS, steps: { 'bonus/a1-frio': true, 'bonus/a3-fogo': false } },
      match({}),
      NOW
    )
    const said = saidBonuses(marks)
    expect(said.byHand).toEqual({ 'a1-frio': true })
    expect(said.byMatch).toMatchObject({ 'a3-fogo': true, 'a2-raio': true })
    // Marked by hand later, it is theirs.
    expect(saidBonuses(withoutYesOf(marks, 'bonus/a2-raio')).byHand).toHaveProperty('a2-raio')
  })
})

it('measures mana and energy shield with the other bonuses that move them', () => {
  const ways = waysToMeasure(who())
  expect(ways).toEqual([
    { 'a4-mana': false, 'a4-licao': 'one-defence' },
    { 'a4-mana': true, 'fim-vida': true, 'a4-licao': 'one-defence' }
  ])
  const defence = withBonuses(known, ways[1]!).has.find(({ node }) => node === 61963)
  expect(defence?.effectId).toBe(53541)
  // Nobody in the second act has a bonus of the fourth.
  const early = personRewards({ ...IN_MAPS, campaign: { ...IN_MAPS.campaign, act: 2 } }, null)
  expect(waysToMeasure(who({ known: early, act: 2 }))).toEqual([])
})
