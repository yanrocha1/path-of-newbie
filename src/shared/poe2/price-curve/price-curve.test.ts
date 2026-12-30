import { expect, it } from 'vitest'
import { CURRENT_TRADE_LEAGUE } from '../trade'
import { bothValues, type LiveValue } from './both-values'
import { curveValue, PROVEN_MS, TOP_OF_ANOTHER_DAY, type CurveValue } from './curve'
import { bySearch, typical } from './curve-measure.test-support'
import { boughtPieces } from './curve-table.test-support'
import { realPoints } from './real-ads.test-support'
import { starterPoints } from './starter-curve'

const points = realPoints()
const LAST = Math.max(...points.map(({ readAt }) => readAt))

it.each([
  ['body es', 1.3, 0.8],
  ['helmet es', 1.4, 0.8],
  ['boots es 30', 1.7, 0.65]
])('tells the price of %s in searches it never saw', (curve, miss, withinTwo) => {
  const { hidden, unknown } = bySearch(points.filter((point) => point.curve === curve))
  const misses = hidden.map((one) => one.miss)
  expect(typical(misses)).toBeLessThan(miss)
  expect(misses.filter((one) => Math.abs(one) <= Math.log(2)).length).toBeGreaterThan(
    misses.length * withinTwo
  )
  expect(hidden.filter(({ isIn }) => isIn).length).toBeGreaterThan(hidden.length * 0.75)
  expect(hidden.length).toBeGreaterThan(unknown)
})

it('was near what was paid for three real pieces, and does not price a dagger of skills', () => {
  const [body, helmet, boots, dagger] = boughtPieces()
  for (const { paid, curve } of [body!, helmet!, boots!]) {
    if (typeof curve === 'string' || curve.is !== 'value') {
      throw new Error('The curve does not know the piece')
    }
    const { middle, low, high } = curve
    expect(Math.max(middle / paid, paid / middle)).toBeLessThan(1.3)
    expect(low).toBeLessThan(paid)
    expect(high).toBeGreaterThan(paid)
  }
  expect(dagger!.curve).toBe('other-line')
})

it('says that it does not know outside what the ads cover', () => {
  const of = (curve: string, value: number) => curveValue(points, { curve, value }, LAST).is
  expect(of('body es', 250)).toBe('unknown')
  expect(of('body es', 2000)).toBe('unknown')
  expect(of('gloves es', 245)).toBe('unknown')
  expect(of('body ar', 950)).toBe('unknown')
  expect(of('body es', 950)).toBe('value')
})

it('leaves more room above, and only above, when all it knows is of another day', () => {
  const at = (now: number) => curveValue(points, { curve: 'boots es 30', value: 370 }, now)
  const [today, later] = [at(LAST), at(LAST + 20 * 60 * 60_000)]
  if (today.is !== 'value' || later.is !== 'value') {
    throw new Error('The curve does not know the boots')
  }
  expect(later.high / today.high).toBeCloseTo(TOP_OF_ANOTHER_DAY)
  expect([later.low, later.middle]).toEqual([today.low, today.middle])
})

it('says nothing from ads of over four days, whoever read them', () => {
  const at = (now: number) => curveValue(points, { curve: 'body es', value: 950 }, now).is
  expect(at(LAST)).toBe('value')
  expect(at(LAST + PROVEN_MS + 1)).toBe('unknown')
})

it('comes with the app only while it was measured to hold, and only in its league', () => {
  expect(starterPoints(CURRENT_TRADE_LEAGUE, LAST).length).toBeGreaterThan(200)
  expect(starterPoints(CURRENT_TRADE_LEAGUE, LAST + PROVEN_MS + 1)).toEqual([])
  expect(starterPoints('Another League', LAST)).toEqual([])
})

const curve: CurveValue = {
  is: 'value',
  low: 18,
  middle: 26,
  high: 38,
  certainty: 'good',
  typicalMiss: 1.2,
  ads: 40,
  searches: 7
}
const live = (more: Partial<LiveValue>): LiveValue => ({
  low: 20,
  high: 30,
  trust: 'medium',
  isLeast: false,
  ads: [],
  ...more
})

it('shows the whole range and trusts it less when the two are over twice apart', () => {
  expect(bothValues(curve, live({ low: 60, high: 80, trust: 'high' }), 1)).toMatchObject({
    low: 18,
    high: 80,
    middle: null,
    trust: 'low',
    isApart: true
  })
})

it('is not held up by a floor that the curve does not reach', () => {
  const both = bothValues(curve, live({ low: 50, high: 50, trust: 'low', isLeast: true }), 1)!
  expect(both).toMatchObject({ low: 26, high: 50, isLeast: false })
  expect(both.middle).toBeLessThan(35)
})

it('is never pulled up by what has been for sale for days', () => {
  const none = { is: 'unknown', why: 'not-covered' } as const
  const recent = [20, 22].map((asks) => ({ asks, hours: 2 }))
  const old = [28, 29, 30].map((asks) => ({ asks, hours: 100 }))
  expect(bothValues(none, live({ ads: [...recent, ...old] }), 1)!.high).toBe(22)
  expect(bothValues(none, live({ low: 28, ads: old }), 1)).toMatchObject({
    high: 28,
    trust: 'low',
    isStale: true
  })
})
