import { expect, it } from 'vitest'
import { asGoodAs } from './as-good-search'
import { exactLines, exactQuery } from './exact-search'
import realAd from './real-trade-ad.test-fixture.json'
import { readTradeAd } from './trade-ad'

/** As the site answered on 2026-12-25, without who sells it. */
it('reads an ad as the site writes it, and asks for each line by its own number', () => {
  const ad = readTradeAd(realAd)!
  expect(ad).toMatchObject({
    seller: 'SomeSeller#1234',
    base: 'Elegant Wraps',
    rarity: 'rare',
    requires: { level: 70, dex: 48, int: 48 },
    amount: 20,
    currency: 'exalted',
    instant: true
  })
  const texts = new Map([
    ['explicit.stat_1999113824', '#% increased Evasion and Energy Shield'],
    ['explicit.stat_4220027924', '#% to Cold Resistance'],
    ['explicit.stat_1671376347', '#% to Lightning Resistance'],
    ['desecrated.stat_3299347043', '# to maximum Life'],
    ['fractured.stat_3695891184', 'Gain # Life per enemy killed']
  ])
  const only = (value: number) => ({ min: value, max: value })
  const { stats, filters } = exactQuery(ad, exactLines(ad, texts), 'whole')
  expect(filters.trade_filters).toEqual({ filters: { account: { input: 'SomeSeller#1234' } } })
  expect(stats[0]!.filters.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
    { id: 'desecrated.stat_3299347043', value: only(118) },
    { id: 'explicit.stat_1671376347', value: only(37) },
    { id: 'explicit.stat_1999113824', value: only(96) },
    { id: 'explicit.stat_4220027924', value: only(43) },
    { id: 'fractured.stat_3695891184', value: only(75) }
  ])
})

it('asks at least what the item has, by the count of the site and however a line was made', () => {
  const texts = new Map([
    ['explicit.stat_3299347043', '# to maximum Life'],
    ['explicit.stat_4067062424', 'Adds # to # Cold Damage to Attacks'],
    ['explicit.stat_1050105434', '# to maximum Mana']
  ])
  const query = (...ids: string[]) => ({
    status: { option: 'securable' as const },
    stats: [{ type: 'and' as const, filters: ids.map((id) => ({ id })) }],
    filters: { type_filters: { filters: {} }, equipment_filters: { filters: { ev: { min: 90 } } } }
  })
  const ad = readTradeAd(realAd)!
  const resists = 'pseudo.pseudo_total_elemental_resistance'
  const good = asGoodAs(
    query('explicit.stat_3299347043', 'explicit.stat_4067062424', resists),
    ad,
    texts
  )
  expect(good).toMatchObject({
    query: {
      stats: [
        { filters: [{ value: { min: 118 } }, { value: { min: 18.44 } }, { value: { min: 80 } }] }
      ],
      filters: { equipment_filters: { filters: { ev: { min: 200 } } } }
    }
  })
  // What was not read in the ad is said, and never taken for good.
  expect(asGoodAs(query('explicit.stat_1050105434'), ad, texts)).toEqual({
    unread: ['# to maximum Mana']
  })
})
