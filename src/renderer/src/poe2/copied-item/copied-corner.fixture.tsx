// An item copied with the conversation closed, in tabs other than Playing.
import { CARD, inApp, number } from '../playing/pretend-app.fixture-data'

export const inBuild = inApp({ tab: 'build', isNew: true })
/** What it gives and what it takes: the longest answer. */
export const inBuildToChoose = inApp({
  tab: 'build',
  isNew: true,
  card: {
    ...CARD,
    result: CARD.result && {
      ...CARD.result,
      answer: 'trade-off',
      reasons: [
        number('effectiveLife', 11_840, 12_655),
        number('lightning', 61, 48),
        number('moveSpeed', 0.3, 0.2)
      ],
      moreWorse: 2
    }
  }
})
export const inTree = inApp({ tab: 'tree', isNew: true })
export const inAtlas = inApp({ tab: 'atlas', isNew: true })
export const inShopping = inApp({ tab: 'shop', isNew: true })
export const inPlaying = inApp({ tab: 'playing', isNew: true })
