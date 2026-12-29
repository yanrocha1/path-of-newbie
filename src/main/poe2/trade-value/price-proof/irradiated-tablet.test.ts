import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import recorded from '../../../../shared/poe2/trade/real-prices/irradiated-tablet.json'
import { createKeptAdsDesk } from '../../price-curve/kept-ads-desk'
import { copied } from '../wide-proof/ask-app.test-support'
import { RATES, type PretendAd } from './pretend-piece.test-support'
import { READ_AT } from './real-market.test-support'

let folder = ''
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'poe2-real-tablet-'))
})
afterAll(() => rm(folder, { recursive: true, force: true }))

const HOUR = 3_600_000
/** What the line that was cut may have said: the answer cannot hang on which. */
const CUT = [
  'Azmeri Spirits',
  'Essences',
  'Rogue Exiles',
  'Shrines',
  'Strongboxes',
  'a Summoning Circle'
]
const STATS = ['explicit.stat_3793155082', 'explicit.stat_2065500219']

const inChaos = [
  ...recorded.chaos,
  ...recorded.divine.map((amount) => amount * recorded.chaosInDivine)
]
const ADS = inChaos.map((amount, at): PretendAd => ({
  piece: {
    category: 'map.tablet',
    base: 'Irradiated Tablet',
    rarity: 'Rare',
    itemLevel: 79,
    level: 0,
    sockets: 0,
    quality: 0,
    corrupted: false,
    numbers: {},
    lines: [
      { stat: 'implicit.stat_4041853756', text: 'Adds Irradiated to a Map\n1 uses remaining' },
      ...recorded.searched.map((text, line) => ({ stat: STATS[line]!, text }))
    ]
  },
  amount,
  currency: 'chaos',
  instant: true,
  seller: `Pretend#${at}`,
  listedAt: READ_AT - 5 * HOUR,
  standsFor: at === inChaos.length - 1 ? recorded.total - at : 1
}))

const copyWith = (cut: string): string =>
  [
    'Item Class: Tablet',
    'Rarity: Rare',
    'Pretend Chart',
    'Irradiated Tablet',
    '--------',
    'Item Level: 79',
    '--------',
    'Adds Irradiated to a Map (implicit)',
    '1 use remaining (implicit)',
    '--------',
    ...recorded.searched,
    `Map has ${recorded.cut}% increased chance to contain ${cut}`,
    recorded.last
  ].join('\r\n')

it.each(CUT.flatMap((cut) => [false, true].map((hasCurve) => ({ cut, hasCurve }))))(
  'the real tablet is from 37 to 48 chaos, if it has $cut, with the curve: $hasCurve',
  async ({ cut, hasCurve }) => {
    const curve = createKeptAdsDesk({
      folder: () => folder,
      league: CURRENT_TRADE_LEAGUE,
      now: () => READ_AT,
      inExalted: (coin) => RATES[coin] ?? null
    })
    await curve.erase()
    const { worth, searches, notKnown } = await copied(copyWith(cut), ADS, {
      at: READ_AT,
      ...(hasCurve && { curve })
    })
    expect(notKnown).toEqual([])
    expect(searches).toBeLessThanOrEqual(2)
    if (worth?.is !== 'range') {
      throw new Error(`no price: ${worth?.is}`)
    }
    const asked = (amount: number): number => (amount * RATES[worth.currency]!) / RATES.chaos!
    expect(asked(worth.low)).toBeGreaterThanOrEqual(recorded.fairInChaos.from)
    expect(asked(worth.high)).toBeLessThanOrEqual(recorded.fairInChaos.to + 0.01)
    // Nobody knows what the other two lines pay, so it never closes.
    expect(worth).toMatchObject({ atLeast: true, trust: 'low' })
    expect(worth.lacks).toContainEqual({
      is: 'line',
      text: `Map has ${recorded.cut}% increased chance to contain ${cut}`
    })
    await curve.erase()
  }
)
