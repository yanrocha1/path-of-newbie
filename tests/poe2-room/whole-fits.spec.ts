// A taskbar leaves the search a window smaller than the game: the button and the cross stay whole in it.
import { expect, test } from '@playwright/test'

/** In the units of the page: 1093 × 614 is 1366 × 768 at 125%, and the last three are at 130%. */
const SIZES = [
  [1024, 768],
  [1366, 768],
  [1093, 614],
  [1440, 900],
  [1920, 1080],
  [787, 590],
  [1050, 590],
  [840, 472]
] as const

for (const [width, height] of SIZES) {
  for (const story of [
    'found',
    'columnFound',
    'columnMany',
    'columnFailedMine',
    'keptJewel',
    'columnKeptJewel',
    'columnKeptPiece'
  ]) {
    test(`${story}: whole in its window at ${width} x ${height}`, async ({ browser, baseURL }) => {
      const page = await browser.newPage({ baseURL, viewport: { width, height } })
      const lefts: number[] = []
      for (const bar of ['', 'bottom', 'top', 'left', 'right']) {
        await page.goto(`/fixtures.html?id=poe2/glance/whole:${story}&theme=dark&bar=${bar}`)
        await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
        await page.waitForTimeout(150)
        const { cut, left } = await page.evaluate(() => {
          const box = (which: string): DOMRect =>
            document.querySelector(which)!.getBoundingClientRect()
          const view = box('[data-seen]')
          return {
            left: box('.whole-item').left,
            cut: [
              '.whole-item',
              '.copied-adjust-foot button',
              '.whole-item > header > [data-fixed]'
            ].filter((which) => {
              const { top, right, bottom, left } = box(which)
              return (
                top < view.top - 0.5 ||
                left < view.left - 0.5 ||
                right > view.right + 0.5 ||
                bottom > view.bottom + 0.5
              )
            })
          }
        })
        expect(cut, `bar: ${bar || 'none'}`).toEqual([])
        // What was done with the copy is said to its last word, which is how to undo it.
        const unsaid = await page.evaluate(() =>
          [...document.querySelectorAll('.whole-item :is(.whole-value, [role="status"])')]
            .filter((line) => line.scrollWidth > line.clientWidth)
            .map((line) => line.textContent)
        )
        expect(unsaid).toEqual([])
        lefts.push(left)
      }
      await page.close()
      if (story.startsWith('column')) {
        // The bag of the game does not move with the bar.
        expect(new Set(lefts).size).toBe(1)
      }
    })
  }
}
