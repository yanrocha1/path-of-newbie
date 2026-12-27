import { describe, expect, it } from 'vitest'
import { limitColor, returnsAt, usedOf } from './limit-words'

describe('usedOf', () => {
  it('never turns an unknown limit into a number', () => {
    expect(usedOf(null)).toBeNull()
    expect(usedOf({ usedPercent: null, resetsAt: 1 })).toBeNull()
    expect(usedOf({ usedPercent: Number.NaN, resetsAt: null })).toBeNull()
  })

  it('stays between 0 and 100', () => {
    expect(usedOf({ usedPercent: 0, resetsAt: null })).toBe(0)
    expect(usedOf({ usedPercent: 41.6, resetsAt: null })).toBe(41)
    expect(usedOf({ usedPercent: 130, resetsAt: null })).toBe(100)
    // Never gone while some is left, never unused once it was.
    expect(usedOf({ usedPercent: 99.6, resetsAt: null })).toBe(99)
    expect(usedOf({ usedPercent: 0.4, resetsAt: null })).toBe(1)
  })
})

describe('limitColor', () => {
  it('changes exactly at 75 and at 90', () => {
    expect(limitColor(74)).toBe(limitColor(0))
    expect(limitColor(75)).not.toBe(limitColor(74))
    expect(limitColor(89)).toBe(limitColor(75))
    expect(limitColor(90)).not.toBe(limitColor(89))
  })
})

describe('returnsAt', () => {
  const now = new Date(2026, 11, 23, 10, 0).getTime()

  it('says only the hour today and the day later on', () => {
    expect(returnsAt(new Date(2026, 11, 23, 18, 40).getTime(), 'pt', now)).toBe('18:40')
    expect(returnsAt(new Date(2026, 11, 28, 9, 5).getTime(), 'pt', now)).toContain('28/12')
  })
})
