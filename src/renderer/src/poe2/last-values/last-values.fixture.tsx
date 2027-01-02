// The last items that had a value, all invented.
import type {
  CopiedItemCard,
  LastValue,
  LastValuesState
} from '../../../../shared/poe2/copied-item'
import { inCoins } from '../../../../shared/poe2/prices'
import { CURRENT_TRADE_LEAGUE, type TradeQuery } from '../../../../shared/poe2/trade'
import { CARD, inApp } from '../playing/pretend-app.fixture-data'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const search: TradeQuery = {
  status: { option: 'available' },
  type: 'Sapphire Ring',
  stats: [],
  filters: { type_filters: { filters: {} } }
}

type Head = CopiedItemCard['head']
const RATES = { exalted: 1, chaos: 12, divine: 240 }
const value = (
  id: string,
  head: Partial<Head>,
  ago: number,
  [low, high, currency]: readonly [number, number, 'exalted' | 'divine' | 'chaos'],
  league = CURRENT_TRADE_LEAGUE
): LastValue => {
  const at = Date.now() - ago
  const inExalted = { low: low * RATES[currency], high: high * RATES[currency] }
  const only = { exalted: 0, chaos: 0, divine: 0, [currency]: 4 }
  const said = inCoins(inExalted, RATES, only)!
  return {
    at,
    league,
    card: {
      id,
      head: { ...CARD.head, unusable: false, ...head },
      text: CARD.text,
      missed: [],
      result: CARD.result,
      worth: {
        is: 'range',
        ...said,
        total: 24,
        at,
        league,
        search,
        trust: 'high',
        why: 'many-near',
        sellers: 9
      }
    }
  }
}

const TEN: readonly LastValue[] = [
  value('1', {}, 20_000, [0.7, 1.1, 'exalted']),
  value('2', { name: 'Invented Bond', base: 'Sapphire Ring', rarity: 'unique' }, 6 * MINUTE, [
    9,
    12,
    'divine'
  ]),
  value('3', { name: 'Storm Shelter', base: 'Iron Ring' }, 48 * MINUTE, [15, 22, 'exalted']),
  value('4', { name: 'Quiet Band', base: 'Ruby Ring' }, 3 * HOUR, [2, 3, 'exalted']),
  value('5', { name: 'Old Circle of a Very Long Invented Name' }, 5 * HOUR, [40, 60, 'exalted']),
  value('6', { name: 'Doom Coil' }, 26 * HOUR, [1, 1, 'exalted']),
  value('7', { name: 'Ash Turn' }, 50 * HOUR, [5, 8, 'chaos']),
  // The clock of the PC was ahead then.
  value('8', { name: 'Far Knot' }, -400 * HOUR, [3, 4, 'exalted']),
  value('9', { name: 'Past Loop' }, 900 * HOUR, [2, 5, 'divine'], 'Pretend League'),
  value('10', { name: 'Past Grip' }, 950 * HOUR, [6, 9, 'exalted'], 'Pretend League')
]

const shop = (again: LastValuesState['again'], more: Partial<Parameters<typeof inApp>[0]> = {}) =>
  inApp({ tab: 'shop', asksSite: true, card: null, lastValues: { values: TEN, again }, ...more })

/** They are behind the three dots of the tab. */
const OPEN = ['Mais opções', 'Últimos preços']
const OPEN_ENGLISH = ['More options', 'Latest prices']
const FIRST = [...OPEN, 'Ver o resultado: Invented Bond']
export const few = shop(null, { press: OPEN })
export const all = shop(null, { press: [...OPEN, 'Ver todos (10)'] })
export const english = shop(null, { language: 'en', press: [...OPEN_ENGLISH, 'See all (10)'] })
export const answer = shop(null, { press: FIRST })
/** The search is off: the button that turns it on is right there. */
export const answerSiteOff = shop(null, { asksSite: false, press: FIRST })
export const answerEnglish = shop(null, {
  language: 'en',
  press: [...OPEN_ENGLISH, 'See the result: Invented Bond']
})
export const looking = shop({ id: '2', busy: true, worth: null }, { press: FIRST })
export const siteDown = shop(
  { id: '2', busy: false, worth: { is: 'failed', search } },
  { press: FIRST }
)
export const otherLeague = shop(null, {
  press: [...OPEN, 'Ver todos (10)', 'Ver o resultado: Past Loop']
})
export const example = shop(null, { character: 'example' })
export const none = inApp({ tab: 'shop', asksSite: true, card: null })
