// An item copied with the conversation closed, in tabs other than Playing.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { CARD, inApp, number } from '../playing/pretend-app.fixture-data'

export const inBuild = inApp({ tab: 'build', isNew: true })
/** What it gives and what it takes: the longest answer. */
export const inBuildToChoose = inApp({
  tab: 'build',
  isNew: true,
  card: {
    ...CARD,
    result: CARD.result && {
      ...CARD.result,
      answer: 'trade-off',
      reasons: [
        number('effectiveLife', 11_840, 12_655),
        number('lightning', 61, 48),
        number('moveSpeed', 0.3, 0.2)
      ],
      moreWorse: 2
    }
  }
})

/** Worth keeping an eye on: what they ask for it is said however little room there is. */
const PRICED: CopiedItemCard = {
  ...CARD,
  asksWorth: true,
  worth: {
    is: 'range',
    total: 41,
    at: 0,
    league: CURRENT_TRADE_LEAGUE,
    search: {
      status: { option: 'available' },
      type: 'Sapphire Ring',
      stats: [],
      filters: { type_filters: { filters: {} } }
    },
    low: 5,
    high: 7,
    currency: 'divine',
    trust: 'high',
    why: 'many-near',
    sellers: 10
  },
  result: CARD.result && {
    ...CARD.result,
    reasons: [number('life', 612, 667), number('fire', 75, 40)],
    moreWorse: 3
  }
}
export const inBuildPriced = inApp({ tab: 'build', isNew: true, card: PRICED })
export const inBuildPricedEnglish = inApp({
  tab: 'build',
  isNew: true,
  language: 'en',
  card: PRICED
})
/** Which build is played is not known, and it is asked. */
export const inBuildPricedAsking = inApp({
  tab: 'build',
  isNew: true,
  card: {
    ...PRICED,
    result: PRICED.result && { ...PRICED.result, answer: 'cannot-tell', why: 'which-character' }
  }
})
export const inTree = inApp({ tab: 'tree', isNew: true })
export const inAtlas = inApp({ tab: 'atlas', isNew: true })
export const inShopping = inApp({ tab: 'shop', isNew: true })
export const inPlaying = inApp({ tab: 'playing', isNew: true })
