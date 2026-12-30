// The count of who uses the app is explained at the end of the first run, and only counts as seen when
// it was in sight. Measured in a real window, also with the app at 130% on the smallest one.
import { expect, test, type Page } from '@playwright/test'

const SMALL = { width: 1093, height: 614 }
const ZOOMED = { width: Math.round(SMALL.width / 1.3), height: Math.round(SMALL.height / 1.3) }

async function open(page: Page, id: string, size: typeof SMALL): Promise<void> {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=${encodeURIComponent(`poe2/count/Count:${id}`)}&theme=dark`)
  await page.waitForFunction(
    () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
    undefined,
    { timeout: 60_000 }
  )
  expect(await page.evaluate(() => document.documentElement.dataset.fixtureError)).toBeUndefined()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
}

/** How much of the box, of its switch and of its text is in sight, and how many lines it says. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('.setup > main')!.getBoundingClientRect()
    const box = document.querySelector('.setup-count')!
    const text = box.querySelector('p')!
    const inSight = (part: Element): boolean => {
      const { top, bottom } = part.getBoundingClientRect()
      return top >= main.top && bottom <= Math.min(main.bottom, innerHeight)
    }
    const words = document.createRange()
    words.selectNodeContents(text)
    return {
      box: inSight(box),
      switch: inSight(box.querySelector('#settings-count')!),
      lines: new Set([...words.getClientRects()].map(({ top }) => Math.round(top))).size,
      told: Reflect.get(window, 'countTold') ?? null
    }
  })

for (const id of ['firstRun', 'firstRunEnglish']) {
  test(`${id}: fits the smallest window without scrolling`, async ({ page }) => {
    await open(page, id, SMALL)
    const seen = await measure(page)
    expect(seen.lines).toBeLessThanOrEqual(3)
    expect(seen).toMatchObject({ box: true, switch: true, told: 'shown' })
  })

  test(`${id}: at 130% it is whole, or is told as seen only once scrolled to`, async ({ page }) => {
    await open(page, id, ZOOMED)
    const first = await measure(page)
    expect(first.lines).toBeLessThanOrEqual(3)
    expect(first.told).toBe(first.box ? 'shown' : null)
    await page.locator('.setup-count').scrollIntoViewIfNeeded()
    await page.waitForTimeout(300)
    expect(await measure(page)).toMatchObject({ box: true, switch: true, told: 'shown' })
  })
}

test('who leaves without having it in sight gets the usual notice', async ({ page }) => {
  await open(page, 'firstRun', { width: 841, height: 300 })
  expect(await measure(page)).toMatchObject({ box: false, told: null })
  await page.evaluate(() =>
    document.querySelector<HTMLElement>('.setup > main > footer .po-button')?.click()
  )
  await expect(page.locator('.app-notices h2', { hasText: 'O app conta' }).first()).toBeAttached()
})
