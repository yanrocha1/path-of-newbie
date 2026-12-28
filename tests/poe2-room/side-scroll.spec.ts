// What is beside the Atlas map scrolls down and never aside: with the scrollbars of the person's
// window, which a hidden browser leaves out of the pictures.
import { expect, test } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const PAGES = [
  'near',
  'eight',
  'eightOpen',
  'followed',
  'found',
  'opened',
  'strong',
  'drawing',
  'bothSides',
  'oneAtlas',
  'takenAgain'
]

const executablePath = process.env.ORCA_FIXTURES_BROWSER
test.use({
  launchOptions: {
    ignoreDefaultArgs: ['--hide-scrollbars'],
    ...(executablePath ? { executablePath } : {})
  }
})

for (const name of PAGES) {
  test(`nothing scrolls aside in ${name}`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]!)
    await page.goto(`/fixtures.html?id=poe2/atlas/main/AtlasMain:${name}&theme=dark`)
    await page.waitForFunction(
      () => document.documentElement.dataset.fixtureState === 'ready',
      undefined,
      { timeout: 60_000 }
    )
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(300)
      const wide = await page.evaluate(() => {
        const areas = [...document.querySelectorAll<HTMLElement>('.main-side, .main-side *')]
          .filter((one) => ['auto', 'scroll'].includes(getComputedStyle(one).overflowX))
          .filter((one) => one.clientWidth > 0)
        return {
          areas: areas.length,
          found: areas
            .filter((one) => one.scrollWidth > one.clientWidth)
            .map((one) => `${one.className} ${one.scrollWidth} > ${one.clientWidth}`)
        }
      })
      // The questions at the foot take no room from what the person presses.
      const cut = await page.evaluate(() => {
        const guide = document.querySelector('.main-side:has(.main-asked) .main-guide')
        const end = guide?.getBoundingClientRect().bottom ?? Infinity
        return [...(guide?.querySelectorAll('.point-card > .buttons button') ?? [])]
          .filter((one) => one.getBoundingClientRect().bottom > end + 1)
          .map((one) => one.textContent)
      })
      expect(cut, `${size.width}x${size.height}`).toEqual([])
      expect(wide.areas).toBeGreaterThan(0)
      expect(wide.found, `${size.width}x${size.height}`).toEqual([])
    }
  })
}
