// Who looks at ten prices wants them all at a glance: how many ads are whole on the screen, unscrolled.
import { expect, test } from '@playwright/test'

const CASES = [
  [1920, 1080, 10],
  [2560, 1440, 10],
  [1440, 900, 7]
] as const

for (const [width, height, least] of CASES) {
  for (const story of ['found', 'without', 'foundEnglish']) {
    test(`${story}: ${least} ads at ${width}`, async ({ browser, baseURL }) => {
      const page = await browser.newPage({ baseURL, viewport: { width, height } })
      await page.goto(`/fixtures.html?id=poe2/glance/whole:${story}&theme=dark`)
      await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
      await page.waitForTimeout(900)
      const { whole, lines } = await page.evaluate(() => {
        const list = document.querySelector('.ads-for-sale > ol')!
        const foot = list.getBoundingClientRect().bottom + 0.5
        return {
          whole: [...list.children].filter((ad) => ad.getBoundingClientRect().bottom <= foot)
            .length,
          lines: [...list.querySelectorAll('.ad-differs')].map((one) =>
            Math.round(one.clientHeight / Number.parseFloat(getComputedStyle(one).lineHeight))
          )
        }
      })
      await page.close()
      expect(whole).toBeGreaterThanOrEqual(least)
      expect(Math.max(...lines)).toBeLessThanOrEqual(2)
    })
  }
}
