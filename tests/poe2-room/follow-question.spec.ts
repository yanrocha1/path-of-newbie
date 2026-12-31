// "Which build do you want to use?": its two answers are in sight without scrolling, however much it
// has to say, with the conversation closed and open. Measured in a real window.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const PAGES = [
  'question',
  'questionEnglish',
  'questionMany',
  'questionManyEnglish',
  'questionInChat'
]

/** What the person can press, by its words, and all of it seen. */
const answersInSight = (page: Page): Promise<(string | null)[]> =>
  page.locator('.follow-choice .swap-buttons button').evaluateAll((buttons) =>
    buttons
      .filter((button) => {
        const { left, right, top, bottom, height } = button.getBoundingClientRect()
        const corners = [
          [left + 3, top + 3],
          [right - 3, top + 3],
          [left + 3, bottom - 3],
          [right - 3, bottom - 3]
        ] as const
        return (
          height >= 26 &&
          corners.every(([x, y]) => button.contains(document.elementFromPoint(x, y)))
        )
      })
      .map((button) => button.textContent)
  )

for (const name of PAGES) {
  for (const size of SIZES) {
    test(`${name}, ${size.width}: both answers are in sight`, async ({ page }) => {
      await page.setViewportSize(size)
      const id = encodeURIComponent(`poe2/build/FollowPanel:${name}`)
      await page.goto(`/fixtures.html?id=${id}&theme=dark`)
      await page.waitForFunction(
        () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
        undefined,
        { timeout: 60_000 }
      )
      expect(
        await page.evaluate(() => document.documentElement.dataset.fixtureError)
      ).toBeUndefined()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(600)
      if (name === 'questionInChat') {
        await page.locator('.folded .notice-line').first().click()
        await page.waitForTimeout(400)
      }
      expect(await answersInSight(page)).toEqual(
        name.endsWith('English')
          ? ['Keep the one here', 'Use the one in the file']
          : ['Ficar com a daqui', 'Usar a do arquivo']
      )
    })
  }
}
