// What just happened never pushes the next point away: nothing scrolls by itself, one thing is open at a
// time, the newest on top, and the others are a line that opens.
import { expect, test, type Page } from '@playwright/test'

const LAPTOP = { width: 1093, height: 614 }
const SIZES = [LAPTOP, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]

async function open(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=poe2/${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('.pl-spot.now').waitFor()
  await page.waitForTimeout(1500)
}

const scrolled = (page: Page): Promise<number> =>
  page.locator('.pl-room').evaluate((room) => room.scrollTop)

for (const size of SIZES) {
  for (const id of [
    'screens/Together:playing',
    'screens/Together:playingEnglish',
    'playing/close-quarters:itemMost',
    'playing/one-notice:level'
  ]) {
    test(`${id}: the next point stays and nothing scrolls ${size.width}`, async ({ page }) => {
      await open(page, id, size)
      expect(await scrolled(page)).toBe(0)
      await expect(page.locator('.pl-title')).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.pl-spot.now')).toBeInViewport({ ratio: 1 })
    })
  }
}

test('on a small laptop one thing is open, and the other opens with a click and nothing is lost', async ({
  page
}) => {
  await open(page, 'screens/Together:playing', LAPTOP)
  const lines = page.locator('.pl-happened-line')
  const level = page.locator('.pl-level')
  const item = page.locator('.pl-copied .copied-brief')
  await expect(level).toBeInViewport({ ratio: 1 })
  await expect(item).toHaveCount(0)
  await expect(lines).toHaveCount(1)
  await expect(lines).toBeInViewport({ ratio: 1 })
  await lines.focus()
  await page.keyboard.press('Enter')
  await expect(level).toHaveCount(0)
  await expect(item.locator('h3')).toBeInViewport({ ratio: 1 })
  await expect(lines).toContainText('nível 22')
  expect(await scrolled(page)).toBe(0)
  await lines.click()
  await level.locator('.action').click()
  // Done with the level, the item is what is left.
  await expect(page.locator('.pl-title')).toBeInViewport({ ratio: 1 })
})
