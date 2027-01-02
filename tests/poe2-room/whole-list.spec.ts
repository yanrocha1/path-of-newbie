// Who looks at ten prices wants them all at a glance: how many ads are whole on the screen, unscrolled.
import { expect, test } from '@playwright/test'

const CASES = [
  [1920, 1080, 10],
  [2560, 1440, 10],
  [1440, 900, 7]
] as const

for (const [width, height, least] of CASES) {
  for (const story of ['found', 'foundMore', 'without', 'foundEnglish']) {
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

/** The lines of the item that are whole beside the ads, without a scroll. */
for (const [story, least] of [
  ['foundMany', 7],
  ['foundEnglish', 7]
] as const) {
  test(`${story}: ${least} lines of the item at 1440`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 900 } })
    await page.goto(`/fixtures.html?id=poe2/glance/whole:${story}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.waitForTimeout(900)
    const whole = await page.evaluate(() => {
      const list = document.querySelector('.search-by-lines > section:first-child ul')!
      const foot = list.getBoundingClientRect().bottom + 0.5
      return [...list.children].filter((one) => one.getBoundingClientRect().bottom <= foot).length
    })
    await page.close()
    expect(whole).toBeGreaterThanOrEqual(least)
  })
}

/** Of the game at a height of 1080, as in src/shared/poe2/windows/whole.ts. */
const PANEL = 666
const COLUMN = [
  ['columnFound', 1920, 1080, 10],
  ['columnFound', 1440, 900, 7],
  ['columnFound', 2560, 1440, 10],
  ['columnFound', 3440, 1440, 10],
  ['columnEnglish', 1440, 900, 7],
  ['columnYours', 1440, 900, 7],
  ['columnMore', 1920, 1080, 10],
  ['columnMany', 1920, 1080, 4],
  ['columnMany', 1440, 900, 4]
] as const

for (const [story, width, height, least] of COLUMN) {
  test(`${story}: ${least} ads in the column at ${width}`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width, height } })
    await page.goto(`/fixtures.html?id=poe2/glance/whole:${story}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.waitForTimeout(900)
    const seen = await page.evaluate(() => {
      const box = (which: string): DOMRect => document.querySelector(which)!.getBoundingClientRect()
      const list = document.querySelector('.ads-for-sale > ol')!
      const foot = Math.min(box('.ads-for-sale > ol').bottom, innerHeight) + 0.5
      return {
        whole: [...list.children].filter((ad) => ad.getBoundingClientRect().bottom <= foot).length,
        left: box('.whole-item').left,
        right: box('.whole-item').right,
        // An ad may be cut, a line of the item never.
        cut: [...document.querySelectorAll('.search-by-lines > section:first-child li > label *')]
          .filter(
            (one) =>
              // Hidden on purpose, for who listens to the screen.
              !one.matches('.po-said') &&
              one.scrollWidth > one.clientWidth + 1 &&
              getComputedStyle(one).display !== 'inline'
          )
          .map((one) => one.textContent),
        button: box('.copied-adjust-foot button').bottom,
        list: box('.ads-for-sale > ol').top
      }
    })
    await page.close()
    const panel = (PANEL * height) / 1080
    expect(seen.whole).toBeGreaterThanOrEqual(least)
    expect(seen.cut).toEqual([])
    expect(seen.left).toBeGreaterThanOrEqual(panel)
    expect(seen.right).toBeLessThanOrEqual(width - panel)
    expect(seen.button).toBeLessThanOrEqual(seen.list)
  })
}

/** A notebook of 1366 by 768 in the 125% of Windows. Who marks lines wants to see them, and the ads as well. */
const LOW = [
  ['found', 7, 7],
  ['foundEnglish', 7, 7],
  ['above', 7, 7],
  ['columnFound', 6, 4],
  ['columnEnglish', 6, 4],
  ['columnMany', 6, 4],
  ['columnAbove', 5, 4],
  ['columnFailedMine', 5, 4]
] as const

for (const [story, lines, ads] of LOW) {
  test(`${story}: ${lines} lines and ${ads} ads at 1093`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ baseURL, viewport: { width: 1093, height: 614 } })
    await page.goto(`/fixtures.html?id=poe2/glance/whole:${story}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.waitForTimeout(900)
    const seen = await page.evaluate(() => {
      const wholeOf = (which: string): number => {
        const list = document.querySelector(which)!
        const foot = Math.min(list.getBoundingClientRect().bottom, innerHeight) + 0.5
        return [...list.children].filter((one) => one.getBoundingClientRect().bottom <= foot).length
      }
      const targets = document.querySelectorAll('.whole-item :is(button, input[type="text"])')
      return {
        lines: wholeOf('.search-by-lines > section:first-child ul'),
        ads: wholeOf('.ads-for-sale > ol'),
        lowest: Math.min(...[...targets].map((one) => one.getBoundingClientRect().height))
      }
    })
    await page.close()
    expect(seen.lines).toBeGreaterThanOrEqual(lines)
    expect(seen.ads).toBeGreaterThanOrEqual(ads)
    expect(seen.lowest).toBeGreaterThanOrEqual(28)
  })
}
