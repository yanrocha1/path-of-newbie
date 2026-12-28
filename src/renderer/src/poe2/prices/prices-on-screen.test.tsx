// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ItemPrice, Prices } from '../../../../shared/poe2/prices'
import { ENGLISH_WORDS } from '../../../../shared/poe2/game-language'
import { copiedCard, copiedWorth } from '../copied-item/copied-item.fixture'
import { CopiedItem } from '../copied-item/CopiedItem'
import { itemTip } from '../game-tip/item-tip'
import { textsIn } from '../i18n/texts'
import { usePoe2Preferences } from '../preferences/preferences-store'
import { sayAskFor, sayPrice, sayWorth, valueToShow } from './price-words'

const AT = new Date(2030, 0, 2, 14, 49).getTime()
const LEAGUE = 'Pretend League'
const price = (change: object = {}): ItemPrice => ({
  is: 'price',
  amount: 122.4,
  currency: 'exalted',
  uncertain: false,
  at: AT,
  league: LEAGUE,
  ...change
})
const listed = (value: number, uncertain = false) => ({
  value,
  currency: 'divine' as const,
  uncertain
})
const READY: Prices = {
  is: 'ready',
  league: LEAGUE,
  at: AT,
  rates: { chaos: 10, exalted: 1, divine: 200 },
  prices: {
    'Pretend Edge\nPretend Axe': listed(3.5),
    'Pretend Rare\nPretend Cap': listed(0.5, true)
  }
}
const piece = (name: string, base: string, rarity = 'UNIQUE') => ({
  id: name,
  name,
  base,
  rarity,
  itemLevel: null,
  levelReq: null,
  quality: null,
  corrupted: false,
  lines: [],
  runeLines: [],
  enchantLines: [],
  implicitLines: [],
  explicitLines: []
})

beforeEach(() => usePoe2Preferences.setState({ language: 'pt', character: 'build' }))
afterEach(() => {
  cleanup()
})

describe('the words of a price', () => {
  const pt = textsIn('pt')
  it('bring the hour, and the day when it is not of today', () => {
    expect(sayPrice(price(), pt, AT + 60_000)).toEqual({
      value: '≈ 120 Exalted',
      known: true,
      others: null,
      about: 'Preço de 14:49 · Pretend League · poe.ninja',
      warning: null
    })
    expect(sayPrice(price(), pt, AT + 24 * 3_600_000).about).toMatch(/02\/01.*14:49/)
    expect(sayPrice(price({ amount: 3.52, currency: 'divine' }), pt).value).toBe('≈ 3,5 Divine')
    expect(sayPrice(price({ amount: null }), pt).value).toBe('menos de 1 Exalted')
    expect(sayPrice(price({ uncertain: true }), textsIn('en')).warning).toMatch(/Low confidence/)
  })

  it('have no number when there is none to trust', () => {
    for (const is of ['old', 'unknown'] as const) {
      const said = sayPrice({ is }, pt)
      expect(said).toMatchObject({ known: false, about: null })
      expect(said.value).not.toMatch(/\d/)
    }
  })
})

describe('the words of what others ask', () => {
  const pt = textsIn('pt')
  it('are a range, how many there are, and how much to trust it', () => {
    expect(sayWorth(copiedWorth, pt)).toEqual({
      title: 'worthLike',
      of: null,
      value: '0,7 a 1,1 Exalted',
      known: true,
      others: null,
      trust: 'confiança boa',
      isWeak: false,
      why: 'Vários vendedores, preços próximos',
      seen: expect.stringMatching(/^Vários vendedores, preços próximos, visto /),
      about: '37 à venda'
    })
    const few = {
      ...copiedWorth,
      low: 2,
      high: 2,
      total: 1,
      trust: 'low',
      why: 'few-sellers',
      sellers: 1
    } as const
    expect(sayWorth(few, pt)).toMatchObject({
      value: '2 Exalted',
      trust: 'confiança baixa',
      why: 'Só 1 vendedor'
    })
    expect(sayWorth(few, pt).about).toBe('só 1 à venda')
    // Few that can be compared are not few for sale.
    expect(sayWorth({ ...few, total: 37 }, pt).about).toBe('37 à venda')
  })

  it.each([
    ['few-alike', 9, 'Poucos parecidos à venda'],
    ['few-alike', 38, 'Menos de 100 à venda'],
    ['few-alike', 240, 'Parecidos, mas não iguais'],
    ['few-sellers', 38, 'Poucos vendedores com preço próximo']
  ] as const)(
    'give a reason that agrees with how many are for sale: %s of %s',
    (why, total, said) => {
      expect(sayWorth({ ...copiedWorth, why, total, sellers: 2 }, pt).why).toBe(said)
    }
  )

  it('never give the price to sell soon as if it were the only one', () => {
    const both = sayAskFor({ quick: 1400, patient: 2000, currency: 'exalted' }, pt)
    expect(both.short).toBe('Rápido 1.400, com calma 2.000 Exalted')
  })

  it('have no more digits than what is known, and the other coins beside the main one', () => {
    const said = (low: number, high: number, change: object = {}) =>
      sayWorth({ ...copiedWorth, low, high, ...change }, pt)
    expect(said(122.4, 187.9).value).toBe('120 a 190 Exalted')
    expect(said(0.004, 0.008).value).toBe('menos de 0,01 Exalted')
    expect(said(0.004, 3).value).toBe('até 3 Exalted')
    const also = [
      { low: 89.2, high: 123, currency: 'chaos' },
      { low: 1783, high: 2457, currency: 'exalted' }
    ] as const
    expect(said(9, 12.4, { currency: 'divine', also })).toMatchObject({
      value: '9 a 12 Divine',
      others: {
        full: '89 a 120 Chaos · 1.800 a 2.500 Exalted',
        short: '≈ 100 Chaos · ≈ 2.100 Exalted'
      }
    })
    const cheap = [
      { low: 0.0035, high: 0.0055, currency: 'divine' },
      { low: 0.07, high: 0.11, currency: 'chaos' }
    ] as const
    expect(said(0.7, 1.1, { also: cheap }).others?.full).toBe(
      'menos de 0,01 Divine · 0,07 a 0,11 Chaos'
    )
    const english = sayWorth({ ...copiedWorth, low: 0.7, high: 1.1, also }, textsIn('en'))
    expect(english).toMatchObject({
      value: '0.7 to 1.1 Exalted',
      others: { full: '89 to 120 Chaos · 1,800 to 2,500 Exalted' }
    })
  })

  it('never tell to come back a minute too soon', () => {
    const { search } = copiedWorth
    for (const is of ['wait', 'stopped'] as const) {
      expect(sayWorth({ is, until: AT + 1000, search }, pt, AT).value).toContain('14:50')
    }
  })

  it('of a pile say what one is worth and what all are', () => {
    expect(sayPrice(price({ amount: 0.4, pile: 12 }), pt).value).toBe(
      '≈ 0,4 Exalted cada · ≈ 4,8 Exalted os 12'
    )
  })
})

it('of a unique shows the average of its name only until there is a value of its own', () => {
  const { search } = copiedWorth
  for (const is of ['looking', 'queued', 'none', 'failed', 'league'] as const) {
    expect(valueToShow({ price: price(), worth: { is, search } })).toHaveProperty('price')
  }
  expect(valueToShow({ price: price(), worth: copiedWorth })).toEqual({ worth: copiedWorth })
  expect(valueToShow({ price: { is: 'old' }, worth: { is: 'failed', search } })).toEqual({
    worth: { is: 'failed', search }
  })
})

describe('the hint of an item', () => {
  const tip = (item: object, prices: Prices): string =>
    JSON.stringify(
      itemTip(
        { kind: 'item', item: item as never },
        {
          ...textsIn('pt'),
          words: ENGLISH_WORDS,
          bases: {},
          gems: {},
          prices,
          person: { level: null, str: null, dex: null, int: null }
        }
      )
    )
  it('has the price of a unique, and only of one', () => {
    expect(tip(piece('Pretend Edge', 'Pretend Axe'), READY)).toMatch(/Preço estimado.*≈ 3,5 Divine/)
    expect(tip(piece('Pretend Rare', 'Pretend Cap'), READY)).toMatch(/≈ 10 Chaos.*Confiança baixa/)
    expect(tip(piece('Pretend Edge', 'Other Axe'), READY)).toContain('sem preço confiável')
    for (const rarity of ['RARE', 'RELIC', 'NORMAL']) {
      expect(tip(piece('Pretend Edge', 'Pretend Axe', rarity), READY)).not.toContain('Preço')
    }
    expect(tip(piece('Pretend Edge', 'Pretend Axe'), { is: 'old' })).toContain('sem preço recente')
    expect(tip(piece('Pretend Edge', 'Pretend Axe'), { is: 'off' })).not.toContain('reço')
  })
})

describe('the copied item', () => {
  const show = (change: object): string => {
    const on = { onAsk: () => {}, onSearch: () => {}, onClose: () => {} }
    render(<CopiedItem card={{ ...copiedCard(null), ...change }} texts={textsIn('pt')} {...on} />)
    return document.body.textContent ?? ''
  }
  it('shows the price main gave it, also while it is being measured', () => {
    expect(show({ price: price({ uncertain: true }) })).toMatch(
      /estimado: ≈ 120 Exalted.*Confiança baixa/
    )
  })
  it('says nothing of prices without one', () => {
    expect(show({})).not.toContain('Preço')
  })
})
