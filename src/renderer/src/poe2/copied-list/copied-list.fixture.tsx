// The items copied from the stash, in the order the app itself gives them. All invented.
import {
  orderCopies,
  type CopiedItemCard,
  type CopiedListState,
  type CopiedReason,
  type CopiedResult,
  type CopyToOrder
} from '../../../../shared/poe2/copied-item'
import type { Poe2PieceAnswer, Poe2PieceJudgement } from '../../../../shared/poe2/engine'
import { CURRENT_TRADE_LEAGUE } from '../../../../shared/poe2/trade'
import { useOwnPieces } from '../live/own-pieces-store'
import { CARD, inApp, type Story } from '../playing/pretend-app.fixture-data'
import { openCopiedList } from './copied-list-store'

type Head = CopiedItemCard['head']
type Copy = {
  name: string
  base: string
  kind: Head['kind']
  slot: string
  out?: string | null
  answer: Extract<Poe2PieceAnswer, CopiedResult['answer']>
  damage?: number
  life?: number
  /** What the change in `life` comes from, by PoB2's name. */
  moves?: 'Life' | 'FireResist'
  more?: Partial<CopiedResult>
  head?: Partial<Head>
  /** In exalted. */
  worth?: readonly [number, number]
}

const number = (
  what: Extract<CopiedReason, { is: 'number' }>['what'],
  before: number,
  after: number
): CopiedReason => ({ is: 'number', what, minion: false, before, after, better: after > before })

const worthOf = ([low, high]: readonly [number, number]): NonNullable<CopiedItemCard['worth']> => ({
  is: 'range',
  low,
  high,
  currency: 'exalted',
  total: 24,
  at: Date.now(),
  league: CURRENT_TRADE_LEAGUE,
  search: {
    status: { option: 'available' },
    stats: [],
    filters: { type_filters: { filters: {} } }
  },
  trust: 'high',
  why: 'many-near',
  sellers: 9
})

function judged({
  slot,
  out,
  answer,
  damage = 0,
  life = 0,
  moves = 'Life'
}: Copy): Poe2PieceJudgement {
  const place = {
    slot,
    answer,
    out: out ?? null,
    otherSetSkill: null,
    otherSetGroup: null,
    unsure: false,
    runes: [],
    anoint: null,
    change: {
      gain: { damage, toughness: life },
      worse: life < 0 ? [moves] : [],
      better: life > 0 ? [moves] : [],
      lacks: null
    }
  }
  return { answer, places: [place] } as unknown as Poe2PieceJudgement
}

const copy = (of: Copy): CopyToOrder => {
  const { name, base, kind, slot, out = null, answer, more, worth } = of
  const { damage = 0, life = 0 } = of
  return {
    id: name,
    text: name,
    missed: [],
    head: { name, base, kind, rarity: 'rare', unusable: false, ...of.head },
    ...(worth && { worth: worthOf(worth) }),
    found: {
      judgement: judged(of),
      result: {
        ...CARD.result!,
        answer,
        place: { slot, out, skill: null },
        reasons: [
          ...(damage ? [number('damage', 1000, 1000 * (1 + damage))] : []),
          ...(life ? [number('effectiveLife', 1000, 1000 * (1 + life))] : [])
        ],
        ...more
      }
    }
  }
}

const RING = copy({
  name: 'Doom Loop',
  base: 'Sapphire Ring',
  kind: 'ring',
  slot: 'Ring 2',
  out: 'Old Band, Iron Ring',
  answer: 'better',
  damage: 0.18,
  life: 0.09,
  worth: [15, 22]
})
const ROBE = copy({
  name: 'Storm Shelter',
  base: 'Vile Robe',
  kind: 'body',
  slot: 'Body Armour',
  out: 'Dusk Coat, Altar Robe',
  answer: 'trade-off',
  damage: 0.12,
  life: -0.08,
  moves: 'FireResist'
})
const BELT = copy({
  name: 'Quiet Clasp',
  base: 'Fine Belt',
  kind: 'belt',
  slot: 'Belt',
  out: 'Grim Cord, Fine Belt',
  answer: 'better',
  life: 0.06,
  worth: [2, 3]
})

const alone = (of: Pick<Copy, 'name' | 'base' | 'kind' | 'slot'>): CopyToOrder =>
  copy({
    ...of,
    answer: 'better',
    more: {
      answer: 'alone',
      reasons: [],
      alone: { slot: of.slot as 'Helmet', why: 'unknown', goal: null, meets: 'some', lacks: [] }
    }
  })

const HAT = alone({ name: 'Hollow Crown', base: 'Magus Tiara', kind: 'helmet', slot: 'Helmet' })
const HIDDEN = copy({
  name: 'Solar Amulet',
  base: 'Solar Amulet',
  kind: 'amulet',
  slot: 'Amulet',
  answer: 'better',
  head: { base: null },
  more: { answer: 'cannot-tell', why: 'unidentified', place: null, reasons: [] }
})

const TEN: readonly CopyToOrder[] = [
  RING,
  ROBE,
  BELT,
  copy({
    name: 'Ember Knot',
    base: 'Amethyst Ring',
    kind: 'ring',
    slot: 'Ring 2',
    out: 'Old Band, Iron Ring',
    answer: 'better',
    damage: 0.04,
    more: { reasons: [number('damage', 1000, 1040), number('chaos', 10, 27)] }
  }),
  copy({
    name: 'Grave Whisper',
    base: 'Attuned Wand',
    kind: 'wand',
    slot: 'Weapon 1',
    out: 'Bone Call, Attuned Wand',
    answer: 'better-later',
    damage: 0.31,
    worth: [40, 60],
    more: { needs: [{ is: 'level', asks: 38, has: 30 }] as never }
  }),
  copy({
    name: 'Swift Steps',
    base: 'Elaborate Sandals',
    kind: 'boots',
    slot: 'Boots',
    out: 'Ash Trail, Elaborate Sandals',
    answer: 'better',
    more: { reasons: [number('moveSpeed', 10, 25)] }
  }),
  copy({
    name: 'Pale Grasp',
    base: 'Adorned Gloves',
    kind: 'gloves',
    slot: 'Gloves',
    out: 'Night Hold, Adorned Gloves',
    answer: 'not-better',
    damage: -0.05
  }),
  copy({
    name: 'Dim Eye',
    base: 'Oracular Focus',
    kind: 'focus',
    slot: 'Weapon 2',
    out: 'Moth Lamp, Oracular Focus',
    answer: 'not-better',
    damage: -0.11,
    life: -0.02
  }),
  HAT,
  HIDDEN
]

// What helps shows in its numbers too, as the engine tells it.
const felt = (items: readonly CopyToOrder[]): readonly CopyToOrder[] =>
  items.map((item) => {
    const place = item.found?.judgement?.places[0]
    const better = item.found?.result.reasons.some((one) => one.is === 'number' && one.better)
    if (place && better && place.answer === 'better') {
      Object.assign(place.change, { better: ['moveSpeed'] })
    }
    return item
  })

const list = (
  items: readonly CopyToOrder[],
  more: Partial<CopiedListState> = {}
): CopiedListState => ({
  items: orderCopies(felt(items)),
  waiting: items.filter(({ found }) => !found).length,
  why: null,
  ...more
})

/** The card under the list, of the item copied last. */
const LAST: CopiedItemCard = { ...CARD, result: RING.found!.result }

const open = (copies: CopiedListState, story: Partial<Story> = {}, worn: string | null = null) => {
  const app = inApp({ copies, card: LAST, ...story })
  return {
    ...app,
    interact: async (...all: Parameters<NonNullable<typeof app.interact>>) => {
      await app.interact?.(...all)
      useOwnPieces.setState({ worn: worn ? { card: worn, slot: 'Ring 2' } : null })
      openCopiedList()
      await new Promise((done) => setTimeout(done, 300))
    }
  }
}

/** Presses, once the list is open. */
const then = (shown: ReturnType<typeof open>, selector: string) => ({
  ...shown,
  interact: async (...all: Parameters<typeof shown.interact>) => {
    await shown.interact(...all)
    document.querySelector<HTMLElement>(selector)?.click()
    await new Promise((done) => setTimeout(done, 300))
  }
})

const THREE = [BELT, RING, ROBE]
/** A full stash: many for the same places. */
const THIRTY: readonly CopyToOrder[] = [
  ...TEN,
  ...Array.from({ length: 20 }, (_, at) => {
    const like = [RING, BELT, TEN[5]!, TEN[6]!][at % 4]!
    const name = `Invented ${like.head.kind} ${at + 1}`
    const place = like.found!.judgement!.places[0]!
    const damage = like === TEN[6] ? -0.02 * at : 0.015 + at / 200
    return copy({
      name,
      base: like.head.base!,
      kind: like.head.kind,
      slot: like === RING && at % 8 === 0 ? 'Ring 1' : place.slot,
      out: place.out,
      answer: damage > 0 ? 'better' : 'not-better',
      damage
    })
  })
]
const without = (item: CopyToOrder): CopyToOrder => ({ ...item, found: null })

export const three = open(list(THREE))
export const threeEnglish = open(list(THREE), { language: 'en' })
export const ten = open(list(TEN))
export const tenAll = then(open(list(TEN)), '.cl-all')
export const tenEnglish = then(open(list(TEN), { language: 'en' }), '.cl-all')
export const thirtyAll = then(open(list(THIRTY)), '.cl-all')
export const rowOpen = then(open(list(TEN)), 'li button.cl-row')
export const measuring = open(list([RING, BELT, ...TEN.slice(3).map(without)]))
export const noneBetter = open(list(TEN.slice(6, 8)))
export const unsure = open(
  list([
    HAT,
    alone({ name: 'Far Band', base: 'Amethyst Ring', kind: 'ring', slot: 'Ring 1' }),
    HIDDEN
  ])
)
export const one = open(list([RING]))
export const wornNow = open(list(THREE), {}, 'Doom Loop')
export const none = open(list([]))
export const noneEnglish = open(list([]), { language: 'en' })
/** The way to the list, from the card of the item copied last. */
export const fromCard = inApp({ copies: list(TEN), card: LAST })
/** That card was closed: the way stays. */
export const fromNoCard = inApp({ copies: list(TEN), card: null })
