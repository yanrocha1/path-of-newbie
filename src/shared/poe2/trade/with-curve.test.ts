import { describe, expect, it } from 'vitest'
import type { CopiedWorth } from './copied-worth'
import { withCurve } from './with-curve'

type Range = Extract<CopiedWorth, { is: 'range' }>
const range = (over: Partial<Range>): Range => ({
  is: 'range',
  low: 50,
  high: 60,
  currency: 'divine',
  also: [{ low: 500, high: 600, currency: 'exalted' }],
  sellers: 3,
  total: 7,
  trust: 'low',
  why: 'spread',
  at: 0,
  league: 'L',
  search: { status: { option: 'securable' }, stats: [] } as unknown as Range['search'],
  ...over
})
const inExalted = (coin: string): number => (coin === 'divine' ? 10 : 1)
const said = (low: number, high: number, over = {}) => ({
  low: low * 10,
  high: high * 10,
  from: 'both' as const,
  isApart: false,
  isLeast: false,
  isStale: false,
  ...over
})

describe('the value of a search beside the curve', () => {
  it('is left as it is when enough people ask it, also from there up', () => {
    for (const many of [
      range({ sellers: 5, trust: 'medium' }),
      range({ sellers: 10, atLeast: true })
    ]) {
      expect(withCurve(many, said(35, 60), inExalted)).toBe(many)
      expect(withCurve(many, said(5, 60, { isApart: true }), inExalted)).toBe(many)
      expect(withCurve(many, said(50, 50, { isStale: true }), inExalted)).toBe(many)
    }
  })

  it('is held back when only a few ask it, in every coin', () => {
    expect(withCurve(range({}), said(35, 60), inExalted)).toMatchObject({
      low: 35,
      high: 60,
      also: [{ low: 350, high: 600, currency: 'exalted' }]
    })
  })

  it('of a few from there up may only begin lower, and still says what was not compared', () => {
    const lacks = [{ is: 'corrupted' }] as const
    const floor = range({ high: 50, atLeast: true, lacks })
    expect(withCurve(floor, said(50, 70, { isLeast: true }), inExalted)).toBe(floor)
    expect(withCurve(floor, said(20, 300, { isApart: true }), inExalted)).toBe(floor)
    for (const how of [{}, { isApart: true }, { isStale: true }]) {
      const held = withCurve(floor, said(30, 50, how), inExalted)
      expect(held).toMatchObject({ low: 30, high: 30, atLeast: true, trust: 'low', lacks })
      expect(held).not.toHaveProperty('atMost')
    }
  })

  it('never goes down for a piece with something the curve does not see', () => {
    const one = range({})
    expect(withCurve(one, said(5, 60, { isApart: true }), inExalted, true)).toBe(one)
    expect(withCurve(one, said(50, 90), inExalted, true)).toMatchObject({ low: 50, high: 90 })
  })

  it('changes nothing when the curve knows nothing', () => {
    const one = range({})
    expect(withCurve(one, null, inExalted)).toBe(one)
    expect(withCurve(one, said(10, 20, { from: 'live' as never }), inExalted)).toBe(one)
  })
})
