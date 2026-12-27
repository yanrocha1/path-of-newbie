import { describe, expect, it } from 'vitest'
import { marksOf, readGemMarks, withMark } from '.'

const mark = (who: string | null, key: string, build = 'one') => ({ build, who, key })

describe('the supports marked as in place', () => {
  it('open with nothing in the data of an older version, or with it damaged', () => {
    for (const raw of [null, '', '{', '[]', 'null', '{"one":3}', '{"one":{"by":{"a":"x"}}}']) {
      expect(marksOf(readGemMarks(raw), 'one', null)).toEqual([])
    }
  })

  it('come and go with a click, and are the same after being kept', () => {
    const once = withMark({}, mark(null, 'a'))
    const kept = readGemMarks(JSON.stringify(withMark(once, mark(null, 'b'))))
    expect(marksOf(kept, 'one', null)).toEqual(['a', 'b'])
    expect(marksOf(withMark(kept, mark(null, 'a')), 'one', null)).toEqual(['b'])
  })

  it('are of each character and each build', () => {
    const marks = withMark(withMark({}, mark('x', 'a')), mark('y', 'b'))
    expect(marksOf(marks, 'one', 'x')).toEqual(['a'])
    expect(marksOf(marks, 'one', 'y')).toEqual(['b'])
    expect(marksOf(marks, 'two', 'x')).toEqual([])
  })

  it('go to the character once the app knows who it is', () => {
    const marks = withMark({}, mark(null, 'a'))
    expect(marksOf(marks, 'one', 'x')).toEqual(['a'])
    expect(marksOf(withMark(marks, mark('x', 'b')), 'one', 'x')).toEqual(['a', 'b'])
  })
})
