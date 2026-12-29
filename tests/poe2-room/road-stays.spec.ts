// The road never moves under the hand: a click on a step only changes the title over it.
import { expect, test } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]

for (const id of ['act4', 'choiceEnglish', 'crowded']) {
  test(`road stays ${id}`, async ({ page }) => {
    await page.setViewportSize(SIZES[0]!)
    await page.goto(`/fixtures.html?id=poe2/leveling/leveling:${id}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.waitForSelector('.lv-stop')
    // The page is told its story twice.
    await page.waitForTimeout(2500)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(300)
      const tops = await page.evaluate(async () => {
        const found: number[] = []
        for (const stop of document.querySelectorAll<HTMLElement>('.lv-stop')) {
          stop.click()
          await new Promise((done) => setTimeout(done, 60))
          found.push(document.querySelector('.lv-stop')!.getBoundingClientRect().top)
        }
        return found
      })
      expect(tops.length).toBeGreaterThan(5)
      expect(Math.max(...tops) - Math.min(...tops), `at ${size.width}`).toBeLessThanOrEqual(2)
    }
  })
}
