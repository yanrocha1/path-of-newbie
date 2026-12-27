import { describe, expect, it } from 'vitest'
import type { Poe2PieceAnswer, Poe2PieceJudgement } from '../engine/piece-judgement'
import { priceIn, rankBySlot, rankPieces, type JudgedCopy, type RankedPiece } from './piece-ranking'

type Gain = { readonly damage?: number; readonly toughness?: number }
const placeIn = (slot: string, answer: Poe2PieceAnswer, gain: Gain) => ({
  slot,
  answer,
  otherSetSkill: slot.endsWith('Swap') ? 'Power Siphon' : null,
  change: { gain, worse: [], better: [], lacks: null }
})
const copy = (
  name: string,
  places: readonly ReturnType<typeof placeIn>[],
  price?: string
): JudgedCopy => ({
  raw: price ? `${name}\n--------\nNote: ~b/o ${price}` : name,
  judgement: {
    answer: places[0]?.answer ?? 'cannot-tell',
    minion: false,
    withRunes: null,
    places
  } as unknown as Poe2PieceJudgement
})
const ranks = (pieces: readonly RankedPiece[]): readonly string[] =>
  pieces.map(({ raw, rank }) => `${rank ?? '-'} ${raw.split('\n')[0]}`)

const COPIES = [
  copy('unknown', [placeIn('Ring 1', 'cannot-tell', { damage: 0.01 })]),
  copy('strong', [placeIn('Ring 1', 'better', { damage: 0.35 })], '1 divine'),
  copy(
    'costly',
    [
      placeIn('Ring 1', 'better', { damage: 0.05 }),
      placeIn('Ring 2', 'trade-off', { damage: 0.6, toughness: -0.1 })
    ],
    '5 exalted'
  ),
  copy('cheap', [placeIn('Ring 1', 'better', { damage: 0.1 })], '2 exalted'),
  copy('small', [placeIn('Boots', 'better', { damage: 0 })], '1 exalted')
]

describe('rankPieces', () => {
  it('puts what takes nothing away first, and what it cannot tell apart from the others', () => {
    expect(ranks(rankPieces(COPIES, { by: 'best' }))).toEqual([
      '1 strong',
      '2 cheap',
      '3 costly',
      '4 small',
      '- unknown'
    ])
  })

  it('looks at the place that gives most of what the order is about', () => {
    expect(ranks(rankPieces(COPIES, { by: 'damage' }))).toEqual([
      '1 costly',
      '2 strong',
      '3 cheap',
      '4 small',
      '- unknown'
    ])
  })

  it('says when two are as good as each other, and a run of them does not drift', () => {
    const near = [0.31, 0.304, 0.298, 0.1].map((damage) =>
      copy(String(damage), [placeIn('Ring 1', 'better', { damage })])
    )
    expect(ranks(rankPieces(near, { by: 'damage' }))).toEqual([
      '1 0.31',
      '1 0.304',
      '3 0.298',
      '4 0.1'
    ])
  })

  it('never compares the skill of the second weapon set with the main one', () => {
    const swap = copy('swap', [
      placeIn('Weapon 1 Swap', 'better', { damage: 1.27 }),
      placeIn('Weapon 1', 'not-better', { damage: -0.58 })
    ])
    expect(ranks(rankPieces([swap, ...COPIES], { by: 'damage' }))[0]).toBe('1 costly')
    const [alone] = rankPieces([swap], { by: 'damage' })
    expect(alone).toMatchObject({ rank: null, group: 'gives', place: { slot: 'Weapon 1 Swap' } })
    expect(ranks(rankBySlot([swap], { by: 'damage' }).get('Weapon 1 Swap') ?? [])).toEqual([
      '1 swap'
    ])
  })

  it('never compares prices in two currencies without knowing what each is worth', () => {
    const byPrice = rankPieces(COPIES, { by: 'price' })
    expect(ranks(byPrice)).toEqual(['1 cheap', '2 costly', '- strong', '- small', '- unknown'])
    const rates = { exalted: 1, divine: 3 }
    const top = (by: 'price' | 'value') => ranks(rankPieces(COPIES, { by, rates })).slice(0, 3)
    expect(top('price')).toEqual(['1 cheap', '2 strong', '3 costly'])
    expect(top('value')).toEqual(['1 strong', '2 cheap', '3 costly'])
  })
})

describe('what came after the first version', () => {
  const change = (more: object) => ({
    gain: { damage: 0 },
    worse: [],
    better: [],
    lacks: null,
    ...more
  })
  const helps = (name: string, more: object): JudgedCopy =>
    copy(name, [{ ...placeIn('Belt', 'better', {}), change: change(more) } as never])

  it('counts what no damage shows, and what does not work today comes first', () => {
    const order = rankPieces(
      [
        ...COPIES,
        helps('resists', { better: ['FireResist'] }),
        helps('mends', { mends: { str: { was: 12, left: 0 } } })
      ],
      { by: 'best' }
    )
    expect(ranks(order)).toEqual([
      '1 mends',
      '2 strong',
      '3 cheap',
      '4 costly',
      '5 resists',
      '6 small',
      '- unknown'
    ])
  })

  it('gives no head start to what solves one need and brings another', () => {
    const trade = (name: string, more: object): JudgedCopy =>
      copy(name, [{ ...placeIn('Amulet', 'trade-off', {}), change: change(more) } as never])
    const mends = { str: { was: 4, left: 0 } }
    const order = rankPieces(
      [
        trade('no spirit', { mends, lacks: { spirit: 15 }, gain: { damage: -0.09 } }),
        trade('life', { gain: { damage: -0.02, toughness: 0.12 } }),
        trade('strength', { mends, gain: { damage: -0.03 } })
      ],
      { by: 'best' }
    )
    expect(ranks(order)).toEqual(['1 strength', '2 life', '3 no spirit'])
  })

  it('leaves for later, however good it is, what the person cannot use yet', () => {
    const [strong, ...others] = COPIES.slice(1)
    const order = rankPieces([{ ...strong!, later: true }, ...others], { by: 'best' })
    expect(ranks(order)).toEqual(['1 cheap', '2 costly', '3 strong', '4 small'])
    expect(order[2]).toMatchObject({ group: 'later' })
  })
})

describe('odd numbers of the engine', () => {
  const lossy = (name: string, damage: number): JudgedCopy =>
    copy(name, [placeIn('Weapon 1', 'trade-off', { damage, toughness: 0.1 })])

  it('leaves last, wherever it came, one with an impossible loss', () => {
    const [a, b, c, odd] = [lossy('a', 0.1), lossy('b', 0.5), lossy('c', 0.3), lossy('odd', -1.5)]
    for (const all of [
      [odd!, a!, b!, c!],
      [a!, odd!, b!, c!],
      [a!, b!, c!, odd!]
    ]) {
      expect(ranks(rankPieces(all, { by: 'best' }))).toEqual(['1 b', '2 c', '3 a', '4 odd'])
    }
  })

  it('gives the same place to two that leave no damage at all', () => {
    const order = rankPieces([lossy('one', -1), lossy('other', -1)], { by: 'best' })
    expect(ranks(order)).toEqual(['1 one', '1 other'])
  })
})

describe('rankBySlot', () => {
  it('orders each place by what the piece does there', () => {
    const bySlot = rankBySlot(COPIES, { by: 'best' })
    expect([...bySlot.keys()].toSorted()).toEqual(['Boots', 'Ring 1', 'Ring 2'])
    expect(ranks(bySlot.get('Ring 1') ?? [])).toEqual([
      '1 strong',
      '2 cheap',
      '3 costly',
      '- unknown'
    ])
  })
})

describe('priceIn', () => {
  it.each([
    ['Note: ~b/o 40 exalted', { amount: 40, currency: 'exalted' }],
    ['Note: ~price 1.5 divine\r', { amount: 1.5, currency: 'divine' }],
    ['Note: ~price 1/2 divine', { amount: 0.5, currency: 'divine' }],
    ['Note: ~price 1/0 divine', null],
    ['Note: ~skip', null],
    ['Note: keep for my alt', null]
  ])('reads %s', (note, price) => {
    expect(priceIn(`Item Level: 80\n--------\n${note}`)).toEqual(price)
  })
})
