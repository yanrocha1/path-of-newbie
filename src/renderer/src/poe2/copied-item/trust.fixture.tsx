// How far to trust a value, over the game and in the app. Every item and price here is invented.
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { overTheGame } from '../glance/over-the-game.fixture-data'
import { CARD, Full, pause } from '../playing/pretend-app.fixture-data'
import { textsIn } from '../i18n/texts'
import { CopiedItem } from './CopiedItem'

type Range = Extract<CopiedWorth, { is: 'range' }>
const DIVINE = 300
/** In exalted, as the app says it in the other coins too. */
const range = (low: number, high: number, more: Partial<Range>): Range => ({
  is: 'range',
  total: 37,
  league: 'Pretend League',
  search: {
    status: { option: 'available' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  trust: 'high',
  why: 'many-near',
  sellers: 9,
  at: new Date().setHours(14, 32),
  low: low / DIVINE,
  high: high / DIVINE,
  currency: 'divine',
  also: [
    { low: low / 12, high: high / 12, currency: 'chaos' },
    { low, high, currency: 'exalted' }
  ],
  ...more
})
const card = (
  id: string,
  worth: CopiedWorth,
  more: Partial<CopiedItemCard> = {}
): CopiedItemCard => ({
  ...CARD,
  head: { name: 'Doom Loop', base: 'Sapphire Ring', kind: 'ring', rarity: 'rare', unusable: false },
  result: {
    ...CARD.result!,
    answer: 'not-better',
    why: null,
    of: null,
    alone: null,
    against: 'mine',
    place: { slot: 'Ring 1', out: 'Old Loop, Sapphire Ring', skill: null },
    needs: [],
    moreWorse: 0,
    also: null,
    unread: null,
    missed: [],
    again: [],
    sale: { answer: 'check-price', why: 'many-wanted' },
    reasons: [
      { is: 'number', what: 'life', minion: false, before: 1420, after: 1351, better: false },
      { is: 'number', what: 'fire', minion: false, before: 75, after: 58, better: false }
    ]
  },
  id,
  asksWorth: true,
  worth,
  ...more
})

const EXALTED = (low: number, high: number, more: Partial<Range>): Range =>
  range(low, high, {
    low,
    high,
    currency: 'exalted',
    also: [
      { low: low / DIVINE, high: high / DIVINE, currency: 'divine' },
      { low: low / 12, high: high / 12, currency: 'chaos' }
    ],
    ...more
  })
const HIGH = card(
  'trust-high',
  EXALTED(40, 48, {
    total: 240,
    sellers: 10,
    sale: { quick: 40, patient: 48 },
    alike: { in: 4, of: 5 },
    lacks: [{ is: 'line', text: '12% increased Attack Speed' }]
  })
)
const MEDIUM = card(
  'trust-medium',
  range(1500, 1950, {
    total: 41,
    sellers: 10,
    trust: 'medium',
    why: 'dear-rare',
    sale: { quick: 4.5, patient: 6.5 }
  })
)
const LOW = card(
  'trust-low',
  range(900, 2700, { total: 2, sellers: 2, trust: 'low', why: 'few-sellers' })
)

/** Only worse ones came, so the value is from there up. */
const FROM_UP = card(
  'trust-from-up',
  EXALTED(9, 9, { total: 112, sellers: 10, trust: 'low', why: 'only-worse', atLeast: true }),
  { paid: { amount: 20, currency: 'exalted' } }
)
const FROM_UP_WIDE = card(
  'trust-from-up-wide',
  EXALTED(8800, 8800, { total: 112, sellers: 10, trust: 'low', why: 'only-worse', atLeast: true })
)
export const overFromUp = overTheGame(FROM_UP, 'dark')
export const overFromUpWide = overTheGame(FROM_UP_WIDE, 'dark')

export const overHigh = overTheGame(HIGH, 'dark')
export const overMedium = overTheGame(MEDIUM, 'dark')
export const overLow = overTheGame(LOW, 'dark')

const nothing = (): void => {}
const inTheApp = (shown: CopiedItemCard, language: 'pt' | 'en' = 'pt') =>
  defineFixture({
    interact: pause,
    render: () => (
      <Full>
        <div
          className="poe2"
          style={{ display: 'grid', minHeight: '100vh', placeItems: 'center', padding: 24 }}
        >
          <div style={{ width: 460, border: '1px solid var(--poe2-frame)' }}>
            <CopiedItem
              card={shown}
              texts={textsIn(language)}
              onAsk={nothing}
              onSearch={nothing}
              onCheck={nothing}
              onClose={nothing}
            />
          </div>
        </div>
      </Full>
    )
  })

const BEFORE = card(
  'before',
  EXALTED(90, 130, {
    total: 6,
    sellers: 6,
    trust: 'low',
    why: 'few-alike',
    canCheck: true
  })
)
const AFTER = card(
  'before',
  EXALTED(76, 104, {
    total: 38,
    sellers: 10,
    trust: 'medium',
    why: 'few-alike',
    sale: { quick: 68, patient: 104 },
    checked: { how: 'looser', change: 'surer' }
  })
)
export const closerBefore = inTheApp(BEFORE)
export const closerLooking = inTheApp({ ...BEFORE, closer: { is: 'looking' } })
export const closerWait = inTheApp({
  ...BEFORE,
  closer: { is: 'wait', until: new Date().setHours(14, 40) }
})
export const closerAfter = inTheApp(AFTER)
export const closerAfterEnglish = inTheApp(AFTER, 'en')

export const appFromUp = inTheApp(FROM_UP)
export const appFromUpEnglish = inTheApp(FROM_UP, 'en')

/** What makes the price of a dagger is one rare line: without it, and then with it. */
const dagger = (id: string, worth: Range): CopiedItemCard => {
  const of = card(id, worth)
  return {
    ...of,
    head: { ...of.head, name: 'Doom Sever', base: 'Storm Dagger', kind: 'dagger' }
  }
}
const DAGGER_BEFORE = dagger(
  'dagger-before',
  range(12, 12, {
    low: 1,
    high: 1,
    currency: 'chaos',
    also: [
      { low: 12, high: 12, currency: 'exalted' },
      { low: 12 / DIVINE, high: 12 / DIVINE, currency: 'divine' }
    ],
    total: 10_000,
    sellers: 10,
    trust: 'medium',
    why: 'some-spread'
  })
)
const DAGGER_AFTER = dagger(
  'dagger-after',
  range(5 * DIVINE, 5 * DIVINE, {
    total: 719,
    sellers: 10,
    trust: 'low',
    why: 'set-apart',
    atLeast: true,
    alike: { in: 6, of: 6 },
    lacks: [{ is: 'fractured' }, { is: 'skill', text: 'Grasp of Darkness' }],
    closest: { low: 10, high: 35 }
  })
)
export const daggerBefore = inTheApp(DAGGER_BEFORE)
export const daggerAfter = inTheApp(DAGGER_AFTER)
export const daggerAfterEnglish = inTheApp(DAGGER_AFTER, 'en')
export const overDaggerBefore = overTheGame(DAGGER_BEFORE, 'dark')
export const overDaggerAfter = overTheGame(DAGGER_AFTER, 'dark')

/** What those for sale ask says nothing of it, and why. The line is in the language of the item. */
const UNSURE = (lacks: Extract<CopiedWorth, { is: 'unsure' }>['lacks']): CopiedItemCard => {
  const { worth: _known, ...of } = card('unsure', range(1, 1, {}))
  return { ...of, worth: { is: 'unsure', search: range(1, 1, {}).search, lacks } }
}
const LONG = UNSURE([
  { is: 'line', text: 'Velocidade de ataque aumentada em 12% com adagas' },
  { is: 'fractured' },
  { is: 'corrupted' }
])
export const unsure = inTheApp(LONG)
export const unsureSpread = inTheApp(UNSURE([]))
export const overUnsure = overTheGame(LONG, 'dark')
export const overUnsureSpread = overTheGame(UNSURE([]), 'dark')
export const overLongLine = overTheGame(
  dagger('long-line', {
    ...range(5 * DIVINE, 5 * DIVINE, { trust: 'low', why: 'set-apart', atLeast: true }),
    alike: { in: 6, of: 6 },
    lacks: [
      { is: 'line', text: 'Quantidade de fendas instáveis encontradas no mapa aumentada em 12%' },
      { is: 'fractured' }
    ]
  }),
  'dark'
)

/** The site did not answer yet, and pieces with about the same number asked this much. */
const GUESSED = card('trust-guess', {
  is: 'looking',
  search: range(1, 1, {}).search,
  guess: { low: 14.4, middle: 31.9, high: 70.7, currency: 'divine' }
})
export const guessed = inTheApp(GUESSED)
export const overGuessed = overTheGame(GUESSED, 'dark')
/** The search and those pieces are far apart. */
const APART = card(
  'trust-apart',
  range(18 * DIVINE, 50 * DIVINE, { total: 7, sellers: 3, trust: 'low', why: 'curve-apart' })
)
export const curveApart = inTheApp(APART)
export const overCurveApart = overTheGame(APART, 'dark')
