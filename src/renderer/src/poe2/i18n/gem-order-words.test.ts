import { expect, it } from 'vitest'
import { enGemOrder } from './en-gem-order'
import { GEM_WHY, ptGemOrder } from './pt-gem-order'

it('says why a gem has its place in at most five words', () => {
  for (const key of Object.values(GEM_WHY)) {
    for (const text of [ptGemOrder[key], enGemOrder[key]]) {
      expect(text.split(/\s+/).length, text).toBeLessThanOrEqual(5)
    }
  }
})
