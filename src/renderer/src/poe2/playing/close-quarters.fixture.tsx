// The Playing tab with the most it may have to say at once: long names, a point of the ascendancy, a
// notice, and the whole answer of a copied item. Everything is invented.
import type {
  CopiedItemCard,
  CopiedReason,
  CopiedResult
} from '../../../../shared/poe2/copied-item'
import type { AheadLack, AheadWhere, LiveState } from '../../../../shared/poe2/live'
import type { CopiedWorth } from '../../../../shared/poe2/trade'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useAheadStore } from '../live/ahead-store'
import { useOwnPieces } from '../live/own-pieces-store'
import { Poe2Shell } from '../shell/Poe2Shell'
import { tellDeath } from './fallen.fixture-data'
import { LACK, whereFor } from './look-ahead.fixture-data'
import { CARD, Full, pause, prepare, type Story } from './pretend-app.fixture-data'
import { PRETEND_BUILD } from './pretend-build.fixture-data'
import { pretendAlso } from './pretend-main.fixture-data'

type Told = {
  /** The line of what comes next. */
  lack?: AheadLack | null
  where?: AheadWhere
  opens?: boolean
  /** The person has another character, so the card says whose the item will be. */
  hasOther?: boolean
}

const at = (story: Story, { lack = null, where, opens, hasOther }: Told = {}) => {
  const show = (): void => {
    prepare({ card: null, isNew: true, asksSite: true, gameLevel: 28, ...story })
    const taken = PRETEND_BUILD.sets.trees[4]!.nodes.slice(0, 27)
    const me = { id: 'invented', className: 'witch', level: 28, points: 26 } as const
    const more: Partial<LiveState> = {
      death: undefined,
      playTime: { level: 0, since: '07:14', isOpen: true },
      character: { level: 28, taken, source: 'game-log', at: '2026-01-01T00:00:00Z' },
      characters: hasOther
        ? [me, { id: 'other', className: 'mercenary', level: 74, points: 90 }]
        : [me]
    }
    tellDeath({ more })
    pretendAlso({
      poe2Live: {
        ahead: async () => ({ next: lack, spirit: null }),
        whereToGet: async () => where ?? whereFor(LACK)
      }
    })
  }
  return defineFixture({
    setup: () => {
      useAheadStore.setState({ of: null, ahead: null, where: null })
      show()
    },
    interact: async () => {
      // The shell looks for the saved files first, and here there are none.
      await pause()
      show()
      await pause()
      // What comes next is measured a moment after the last change.
      await pause()
      await pause()
      if (opens) {
        document.querySelector<HTMLElement>('.pl-ahead')?.click()
        await pause()
      }
      useOwnPieces.setState({ worn: null })
    },
    render: () => (
      <Full>
        <Poe2Shell />
      </Full>
    )
  })
}

const number = (
  what: Extract<CopiedReason, { is: 'number' }>['what'],
  before: number,
  after: number,
  better = after > before
): CopiedReason => ({ is: 'number', what, minion: false, before, after, better })

const RANGE: Extract<CopiedWorth, { is: 'range' }> = {
  is: 'range',
  total: 180,
  at: 0,
  league: 'Pretend League',
  search: {
    status: { option: 'available' },
    type: 'Sapphire Ring',
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  low: 3,
  high: 5,
  currency: 'exalted',
  trust: 'high',
  why: 'many-near',
  sellers: 9
}

const cardOf = (
  result: Partial<CopiedResult>,
  more: Partial<CopiedItemCard> = {}
): CopiedItemCard => ({
  ...CARD,
  head: {
    name: 'Cataclysm Keeper of Long Nights',
    base: 'Pretend Sapphire Ring',
    kind: 'ring',
    rarity: 'rare',
    unusable: false
  },
  asksWorth: true,
  worth: RANGE,
  ...more,
  result: {
    ...CARD.result!,
    against: 'mine',
    of: { is: 'character', className: 'lich', level: 28 },
    place: { slot: 'Ring 1', out: 'Whispering Halo of Winter, Sapphire Ring', skill: null },
    ...result
  }
})

const BETTER = cardOf({
  reasons: [
    number('effectiveLife', 11_840, 12_655),
    number('lightning', 48, 61),
    number('moveSpeed', 0.2, 0.3)
  ]
})
/** Everything an answer may carry. */
const MOST = cardOf(
  {
    answer: 'trade-off',
    needs: [{ is: 'lack', what: 'int', missing: 12 }],
    reasons: [
      number('effectiveLife', 11_840, 12_655),
      number('lightning', 61, 48),
      number('moveSpeed', 0.3, 0.2)
    ],
    moreWorse: 2,
    unsure: true,
    missed: ['A line nobody understands yet']
  },
  {
    missed: ['A line nobody understands yet'],
    worth: {
      ...RANGE,
      low: 9,
      high: 12,
      currency: 'divine',
      also: [
        { low: 90, high: 120, currency: 'chaos' },
        { low: 1800, high: 2400, currency: 'exalted' }
      ],
      trust: 'low',
      why: 'spread'
    }
  }
)

export const item = at({ card: BETTER })
export const itemEnglish = at({ card: BETTER, language: 'en' })
export const itemLooking = at({
  card: { ...BETTER, worth: { is: 'looking', search: RANGE.search } }
})
/** The value, how far to trust it and what it is of are longer than the card. */
const MEDIUM: CopiedItemCard = {
  ...BETTER,
  worth: {
    ...RANGE,
    low: 5,
    high: 8,
    trust: 'medium',
    why: 'few-alike',
    also: [
      { low: 0.02, high: 0.03, currency: 'divine' },
      { low: 0.4, high: 0.7, currency: 'chaos' }
    ]
  }
}
export const itemMedium = at({ card: MEDIUM })
export const itemMediumEnglish = at({ card: MEDIUM, language: 'en' })
export const itemMost = at({ card: MOST }, { hasOther: true })
export const itemMostEnglish = at({ card: MOST, language: 'en' }, { hasOther: true })
/** Not for this build, but another one the person kept wants it. */
const OTHER = cardOf(
  {
    answer: 'other-build',
    why: 'other-weapon',
    place: null,
    against: null,
    of: { is: 'character', className: 'mercenary', level: 79 },
    reasons: [
      { is: 'mod', line: '+4 to Level of all Chaos Spell Skills', tier: 1 },
      { is: 'mod', line: '78% increased Chaos Damage', tier: 2 }
    ],
    sale: { answer: 'check-price', why: 'many-wanted' }
  },
  {
    among: [{ className: 'lich', isAnother: false }],
    serves: {
      className: 'lich',
      isAnother: false,
      gain: { what: 'damage', percent: 82 },
      ready: false
    }
  }
)
/** The longest that line may be, with the piece it was compared with. */
const OTHER_MOST: CopiedItemCard = {
  ...OTHER,
  among: [{ className: 'lich', isAnother: true }],
  serves: {
    className: 'lich',
    isAnother: true,
    gain: { what: 'effectiveLife', percent: 188 },
    ready: true
  },
  result: {
    ...OTHER.result!,
    answer: 'not-better',
    why: null,
    against: 'mine',
    place: { slot: 'Ring 1', out: 'Whispering Halo of Winter, Sapphire Ring', skill: null }
  }
}
export const itemOther = at({ card: OTHER })
export const itemOtherEnglish = at({ card: OTHER, language: 'en' })
export const itemOtherMost = at({ card: OTHER_MOST }, { hasOther: true })
export const itemOtherMostEnglish = at({ card: OTHER_MOST, language: 'en' }, { hasOther: true })
const { among: _among, serves: _serves, ...SELL } = OTHER
export const itemToSell = at({ card: SELL })

/** With the line of what comes next as well, the column is at its shortest. */
const LONG: AheadLack = { ...LACK, unsure: true, of: 'lent' }
export const itemAndNotice = at({ card: BETTER }, { lack: LONG })

export const itemMostAndNotice = at({ card: MOST }, { hasOther: true, lack: LONG })

const WAYS: AheadWhere = {
  ...whereFor(LONG),
  rows: [
    ...whereFor(LONG).rows,
    {
      slot: 'Body Armour',
      own: {
        name: 'Whispering Shell of Winter',
        base: 'Pretend Robe',
        kind: 'body',
        rarity: 'rare',
        unusable: false
      },
      lines: ['+15 to Intelligence'],
      instead: null,
      gives: 15,
      left: 0
    }
  ]
}
export const notice = at({}, { lack: LONG })
export const noticeEnglish = at({ language: 'en' }, { lack: LONG })
export const where = at({}, { lack: LONG, opens: true, where: WAYS })
export const whereEnglish = at({ language: 'en' }, { lack: LONG, opens: true, where: WAYS })
