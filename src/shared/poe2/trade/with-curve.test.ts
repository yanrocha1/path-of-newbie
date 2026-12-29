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
  it('is never pulled down when enough people ask it', () => {
    const many = range({ sellers: 6, trust: 'medium', why: 'few-alike' })
    expect(withCurve(many, said(35, 60), inExalted)).toEqual(many)
    expect(withCurve(many, said(10, 60, { isApart: true }), inExalted)).toMatchObject({
      low: 50,
      high: 60,
      trust: 'low'
    })
  })

  it('is held back when only a few ask it, in every coin', () => {
    expect(withCurve(range({}), said(35, 60), inExalted)).toMatchObject({
      low: 35,
      high: 60,
      also: [{ low: 350, high: 600, currency: 'exalted' }]
    })
  })

  it('is no longer "from so much up" when the curve says less', () => {
    const floor = range({ high: 50, atLeast: true })
    expect(withCurve(floor, said(50, 70, { isLeast: true }), inExalted)).toEqual(floor)
    expect(withCurve(floor, said(30, 50), inExalted)).toMatchObject({ low: 30, high: 50 })
    expect(withCurve(floor, said(30, 50), inExalted)).not.toHaveProperty('atLeast')
  })

  it('changes nothing when the curve knows nothing', () => {
    const one = range({})
    expect(withCurve(one, null, inExalted)).toBe(one)
    expect(withCurve(one, said(10, 20, { from: 'live' as never }), inExalted)).toBe(one)
  })
})
