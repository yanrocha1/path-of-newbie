// The list opens at the step of now, stays still while it is read, and always has a way back.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
const NOW = '.ll-row[aria-current="step"]'

async function open(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=poe2/leveling/leveling:${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator(NOW).waitFor()
  // The page is told its story twice.
  await page.waitForTimeout(2500)
}
/** Where a line is on the screen. */
const topOf = (page: Page, where: string): Promise<number> =>
  page
    .locator(where)
    .first()
    .evaluate((one) => one.getBoundingClientRect().top)

for (const size of SIZES) {
  for (const id of ['listBeginning', 'listMiddle', 'listCrowded', 'listOver']) {
    test(`${id} opens at the step of now ${size.width}`, async ({ page }) => {
      await open(page, id, size)
      await expect(page.locator(NOW)).toHaveCount(1)
      await expect(page.locator(`${NOW} .ll-mark`)).toBeInViewport({ ratio: 1 })
      await expect(page.locator('.ll-back')).toHaveCount(0)
      const covered = await page.evaluate((now) => {
        const acts = document.querySelector('.ll-top')!.getBoundingClientRect()
        return document.querySelector(now)!.getBoundingClientRect().top < acts.bottom - 1
      }, NOW)
      expect(covered).toBe(false)
    })
  }

  test(`a mark moves nothing, and the acts stay on top ${size.width}`, async ({ page }) => {
    await open(page, 'listMiddle', size)
    const acts = await topOf(page, '.lv-acts')
    const next = await page.locator(NOW).getAttribute('data-step')
    const own = `[data-step="${next}"]`
    const before = await topOf(page, own)
    await page.locator(`${own} .ll-mark`).focus()
    await page.keyboard.press('Space')
    await expect(page.locator(own)).toHaveAttribute('data-state', 'done')
    // The keyboard is still on it, to take the mark back.
    await expect(page.locator(`${own} .ll-mark`)).toBeFocused()
    expect(Math.abs((await topOf(page, own)) - before)).toBeLessThanOrEqual(2)

    await page.locator('.lv-acts button').nth(4).click()
    await expect(page.locator('.lv-acts button').nth(4)).toHaveAttribute('aria-pressed', 'true')
    expect(await topOf(page, '.lv-acts')).toBe(acts)
    // Marked back while they read another act: nothing goes there by itself.
    const read = await topOf(page, '[data-act="5"] h2')
    await page.waitForTimeout(500)
    expect(await topOf(page, '[data-act="5"] h2')).toBe(read)
    await page.locator('.ll-back').click()
    await expect(page.locator(NOW)).toBeInViewport({ ratio: 1 })
    await expect(page.locator('.ll-back')).toHaveCount(0)
    await expect(page.locator(`${NOW} .ll-mark`)).toBeFocused()
  })

  test(`the acts say which one is read ${size.width}`, async ({ page }) => {
    await open(page, 'listMiddle', size)
    await page.locator('.ll-act[data-act="6"]').hover()
    await page.mouse.wheel(0, 20_000)
    await expect(page.locator('.lv-acts button').last()).toHaveAttribute('aria-pressed', 'true')
    await page.mouse.wheel(0, -20_000)
    await expect(page.locator('.lv-acts button').first()).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('[data-act="1"] .ll-row')).toHaveCount(1)
  })
}

test('the switch leaves the road where it was', async ({ page }) => {
  for (const id of ['act2', 'atlasRoad']) {
    await page.setViewportSize(SIZES[0]!)
    await page.goto(`/fixtures.html?id=poe2/leveling/leveling:${id}&theme=dark`)
    await page.locator('.lv-stop').first().waitFor()
    await page.waitForTimeout(2500)
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await page.waitForTimeout(300)
      const where = await topOf(page, '.lv-stop')
      const without = await page.addStyleTag({ content: '.lv-ways { display: none !important }' })
      expect(await topOf(page, '.lv-stop'), `${id} at ${size.width}`).toBeCloseTo(where, 0)
      await without.evaluate((style) => (style as HTMLStyleElement).remove())
    }
  }
})

test('a long step is low in a small window, and all its words can be read', async ({ page }) => {
  await open(page, 'listCrowded', SIZES[0]!)
  // The next one is a piece of a long name, with what leaves and why.
  const words = page.locator(`${NOW} .ll-said`)
  await expect(page.locator(`${NOW} .ll-out`)).toBeVisible()
  expect((await page.locator(NOW).boundingBox())!.height).toBeLessThanOrEqual(614 * 0.26)
  const tip = page.locator('.game-tip')
  const [first, last] = ['nível de gemas de chaos', 'sem gastar ouro à toa.']
  await words.click()
  await expect(tip).toHaveAttribute('data-pinned', 'true')
  await expect(tip).toContainText(first)
  await expect(tip).toContainText(last)
  await page.keyboard.press('Escape')
  await expect(tip).toHaveCount(0)

  await page.locator(`${NOW} .ll-mark`).focus()
  await page.keyboard.press('Shift+Tab')
  await expect(words).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tip).toBeFocused()
  await expect(tip).toContainText(last)
  await page.keyboard.press('Escape')
  await expect(words).toBeFocused()
})

test('words that fit are no button', async ({ page }) => {
  await open(page, 'listMiddle', SIZES[2]!)
  await expect(page.locator('.ll-said').first()).toBeVisible()
  await expect(page.locator('.ll-said[role="button"]')).toHaveCount(0)
})
