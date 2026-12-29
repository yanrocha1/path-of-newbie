// The item just copied, over the Build: its price is always said, and it covers neither the numbers
// of the build nor its name, however little room there is.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  // The narrowest beside the name, as also with the app at 130% on a small screen.
  { width: 840, height: 600 },
  { width: 1093, height: 614 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const PRICES = {
  inBuildPriced: '5 a 7 Divine',
  inBuildPricedEnglish: '5 to 7 Divine',
  inBuildPricedAsking: '5 a 7 Divine'
}

/** What is seen of a text: nothing of it cut by the card or hidden. */
const seen = (page: Page, selector: string): Promise<string | null> =>
  page.evaluate((where) => {
    const card = document.querySelector('.copied-corner')!.getBoundingClientRect()
    const one = document.querySelector<HTMLElement>(`.copied-corner ${where}`)
    const box = one?.getBoundingClientRect()
    const isWhole = one && one.scrollWidth <= one.clientWidth + 1
    return isWhole && box && box.height > 0 && box.bottom <= card.bottom && box.right <= card.right
      ? one.innerText.replace(/\s+/g, ' ')
      : null
  }, selector)

for (const [name, price] of Object.entries(PRICES)) {
  test(name, async ({ page }) => {
    await page.setViewportSize(SIZES[0]!)
    await page.goto(
      `/fixtures.html?id=${encodeURIComponent(`poe2/copied-item/copied-corner:${name}`)}&theme=dark`
    )
    await page.waitForSelector('.copied-corner footer .primary', { state: 'attached' })
    await page.evaluate(() => document.fonts.ready)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      const at = `${name} ${size.width}x${size.height}`
      await expect.poll(() => seen(page, '.value-line'), at).toContain(price)
      expect(await seen(page, '.copied-answer h3'), at).toBeTruthy()
      const apart = await page.evaluate(() => {
        const card = document.querySelector('.copied-corner')!.getBoundingClientRect()
        const words = document.createRange()
        words.selectNodeContents(document.querySelector('.bd-head h1')!)
        return {
          numbers: document.querySelector('.bd-numbers')!.getBoundingClientRect().top - card.bottom,
          name: card.left - words.getBoundingClientRect().right
        }
      })
      expect(apart.numbers, at).toBeGreaterThanOrEqual(7.5)
      expect(apart.name, at).toBeGreaterThanOrEqual(12)
    }
  })
}
