import { describe, expect, it } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../trade/trade-link'
import {
  inExalted,
  OLDEST_PRICE_MS,
  priceOfStack,
  pricesNow,
  priceOfUnique,
  type ItemPrice
} from './item-price'
import { inCoins } from './coins'
import { PRICES_FILE_URL, readPriceFile } from './price-file'

const AT = Date.parse('2030-01-01T12:00:00.000Z')
const file = (change: object = {}): string =>
  JSON.stringify({
    formato: 1,
    liga: CURRENT_TRADE_LEAGUE,
    coletadoEm: '2030-01-01T12:00:00.000Z',
    cambio: { chaos: 10, exalted: 1, divine: 200 },
    itens: [
      { nome: 'Pretend Edge', base: 'Pretend Axe', valor: 3.5, moeda: 'divine' },
      { nome: 'Pretend Edge', base: 'Runemastered Pretend Axe', valor: 0.25, moeda: 'divine' },
      { nome: 'Pretend Dust', base: 'Pretend Ring', valor: 0.004, moeda: 'divine' },
      { nome: 'Pretend Rare', base: 'Pretend Cap', valor: 300, moeda: 'exalted', incerto: true }
    ],
    semPreco: [
      { nome: 'Pretend Leap', base: 'Pretend Cap', ultimoConfiavel: { valor: 9, moeda: 'divine' } }
    ],
    ...change
  })
const of = (name: string, base: string, change: object = {}, now = AT): ItemPrice | null =>
  priceOfUnique(pricesNow(readPriceFile(file(change)), now), name, base)

describe('the price of a unique', () => {
  it('goes by name and base, in the largest coin that gives one or more, and beside it in the others', () => {
    expect(of('Pretend Edge', 'Pretend Axe')).toMatchObject({ amount: 3.5, currency: 'divine' })
    expect(of('Pretend Edge', 'Runemastered Pretend Axe')).toMatchObject({
      amount: 5,
      currency: 'chaos',
      also: [
        { low: 0.25, high: 0.25, currency: 'divine' },
        { low: 50, high: 50, currency: 'exalted' }
      ],
      uncertain: false,
      at: AT,
      league: CURRENT_TRADE_LEAGUE
    })
    expect(of('Pretend Rare', 'Pretend Cap')).toMatchObject({
      amount: 1.5,
      currency: 'divine',
      uncertain: true
    })
    expect(of('Pretend Dust', 'Pretend Ring')).toMatchObject({
      amount: 0.8,
      currency: 'exalted'
    })
  })

  it('stays in the currency of the file when it brings no rates to trust', () => {
    for (const cambio of [
      undefined,
      {},
      { chaos: 10, exalted: 1, divine: 0 },
      // A coin out of its place, and one beyond all sense.
      { chaos: 10, exalted: 1, divine: 5 },
      { chaos: 10, exalted: 1e-9, divine: 200 }
    ]) {
      expect(of('Pretend Dust', 'Pretend Ring', { cambio })).toMatchObject({
        amount: 0.004,
        currency: 'divine'
      })
      expect(of('Pretend Dust', 'Pretend Ring', { cambio })).not.toHaveProperty('also')
    }
  })

  it('is not made up for an item without one, whatever the file remembers of it', () => {
    expect(of('Pretend Leap', 'Pretend Cap')).toEqual({ is: 'unknown' })
    expect(of('Pretend Edge', 'Other Axe')).toEqual({ is: 'unknown' })
    expect(of('constructor', '')).toEqual({ is: 'unknown' })
  })

  it('has no number after 48 hours, nor with a clock that far off', () => {
    const name = ['Pretend Edge', 'Pretend Axe'] as const
    expect(of(...name, {}, AT + OLDEST_PRICE_MS)).toMatchObject({ is: 'price' })
    expect(of(...name, {}, AT + OLDEST_PRICE_MS + 1)).toEqual({ is: 'old' })
    expect(of(...name, {}, AT - OLDEST_PRICE_MS - 1)).toEqual({ is: 'old' })
  })

  it('says nothing of another league, and nothing without a file', () => {
    expect(of('Pretend Edge', 'Pretend Axe', { liga: `HC ${CURRENT_TRADE_LEAGUE}` })).toBeNull()
    expect(
      of('Pretend Edge', 'Pretend Axe', { liga: ` ${CURRENT_TRADE_LEAGUE.toLowerCase()}` })
    ).toMatchObject({ is: 'price' })
    expect(priceOfUnique(pricesNow(null, AT), 'Pretend Edge', 'Pretend Axe')).toBeNull()
  })
})

describe('the price file', () => {
  it('is refused whole when it is not the expected one', () => {
    for (const change of [
      { formato: 2 },
      { liga: '' },
      { liga: 7 },
      { coletadoEm: 'ontem' },
      { itens: {} },
      { itens: Array.from({ length: 3001 }, () => ({})) }
    ]) {
      expect(readPriceFile(file(change)), JSON.stringify(change).slice(0, 60)).toBeNull()
    }
    for (const text of ['', 'null', '[]', '<html>']) {
      expect(readPriceFile(text)).toBeNull()
    }
  })

  it('leaves out only the items that make no sense', () => {
    const good = { nome: 'A', base: 'B', valor: 1, moeda: 'divine' }
    const itens = [
      good,
      null,
      { ...good, nome: 'x'.repeat(81) },
      { ...good, nome: 'C', valor: 0 },
      { ...good, nome: 'D', valor: '3' },
      { ...good, nome: 'E', moeda: 'mirror' }
    ]
    expect(Object.keys(readPriceFile(file({ itens }))!.prices)).toEqual(['A\nB'])
  })

  it('is ours, never the site of prices nor the trade site', () => {
    expect(PRICES_FILE_URL ?? '').not.toMatch(/poe\.ninja|pathofexile\.com/)
  })
})

describe('what comes in piles', () => {
  const empilhaveis = {
    coletadoEm: '2030-01-01T12:00:00.000Z',
    moeda: 'divine',
    precos: {
      'Orb of Alchemy': 0.002,
      'Pretend Rune': 0.0001,
      'Uncut Pretend Gem (Level 19)': 0.5,
      'Pretend Broken': 'x'
    }
  }
  const prices = (change: object = {}, now = AT) =>
    pricesNow(readPriceFile(file({ empilhaveis: { ...empilhaveis, ...change } })), now)
  const text = (name: string, ...more: string[]): string =>
    ['Item Class: Stackable Currency', 'Rarity: Currency', name, '--------', ...more].join('\n')

  it('has the price of one, and how many there are', () => {
    expect(priceOfStack(prices(), text('Orb of Alchemy', 'Stack Size: 12/20'), AT)).toMatchObject({
      amount: 0.4,
      currency: 'exalted',
      pile: 12
    })
    expect(priceOfStack(prices(), text('Pretend Rune'), AT)).toMatchObject({ amount: 0.02 })
    expect(priceOfStack(prices(), text('Uncut Pretend Gem', 'Level: 19'), AT)).toMatchObject({
      amount: 10,
      currency: 'chaos'
    })
    for (const name of ['Pretend Broken', 'Other', 'constructor']) {
      expect(priceOfStack(prices(), text(name), AT)).toBeNull()
    }
  })

  it('of a coin is one of it, whatever the file rounded it to', () => {
    const rounded = prices({ precos: { 'Chaos Orb': 0.049, 'Pretend Rune': 0.0001 } })
    expect(priceOfStack(rounded, text('Chaos Orb', 'Stack Size: 3/20'), AT)).toMatchObject({
      amount: 1,
      currency: 'chaos',
      also: [{ low: 0.05 }, { low: 10, currency: 'exalted' }],
      pile: 3
    })
    expect(priceOfStack(rounded, text('Divine Orb'), AT)).toMatchObject({
      amount: 1,
      currency: 'divine',
      also: [
        { low: 20, currency: 'chaos' },
        { low: 200, currency: 'exalted' }
      ]
    })
  })

  it('has its own age, and a file without it, or with it broken, keeps the uniques', () => {
    const old = prices({ coletadoEm: '2029-12-29T12:00:00.000Z' })
    expect(priceOfStack(old, text('Orb of Alchemy'), AT)).toEqual({ is: 'old' })
    for (const broken of [undefined, null, 7, { moeda: 'gold' }]) {
      expect(of('Pretend Edge', 'Pretend Axe', { empilhaveis: broken })).toMatchObject({
        amount: 3.5
      })
    }
  })

  it('turns what others ask into exalted, and does not guess a currency it does not know', () => {
    expect(inExalted(prices(), 'divine')).toBe(200)
    expect(inExalted(prices(), 'chaos')).toBe(10)
    expect(inExalted(prices(), 'alch')).toBeCloseTo(0.4)
    expect(inExalted(prices(), 'pretend')).toBeNull()
    expect(inExalted({ is: 'off' }, 'exalted')).toBe(1)
    expect(inExalted({ is: 'off' }, 'divine')).toBeNull()
    // Too old to show is too old to convert with.
    expect(inExalted(prices({}, AT + OLDEST_PRICE_MS + 1), 'chaos')).toBeNull()
  })
})

it('says a range in no coin so large that its cheap end is nearly nothing', () => {
  const rates = { chaos: 10, exalted: 1, divine: 200 }
  expect(inCoins({ low: 8, high: 200 }, rates)).toMatchObject({ low: 0.8, currency: 'chaos' })
  expect(inCoins({ low: 60, high: 200 }, rates)).toMatchObject({ low: 0.3, currency: 'divine' })
  // With no better one, it stays in the largest.
  expect(inCoins({ low: 0.05, high: 300 }, rates)).toMatchObject({ currency: 'divine' })
})
