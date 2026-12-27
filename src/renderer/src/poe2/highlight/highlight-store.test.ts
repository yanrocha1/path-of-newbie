import { beforeEach, describe, expect, it } from 'vitest'
import { clearHighlights, showHighlights, useHighlights } from './highlight-store'

describe('highlights', () => {
  beforeEach(clearHighlights)

  it('drops the previous answer’s marks, even when the new answer has none', () => {
    showHighlights('a', ['item:ring1', 'stat:chaos'])
    showHighlights('b', ['item:belt'])
    expect(useHighlights.getState()).toEqual({ answerId: 'b', targets: ['item:belt'] })
    showHighlights('c', [])
    expect(useHighlights.getState()).toEqual({ answerId: 'c', targets: [] })
  })

  it('writes nothing while an arriving answer points at the same pieces', () => {
    showHighlights('a', ['item:ring1'])
    const before = useHighlights.getState()
    showHighlights('a', ['item:ring1'])
    expect(useHighlights.getState()).toBe(before)
  })
})
