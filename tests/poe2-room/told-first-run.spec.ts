// The search for prices and the count are told in one screen, and only count as seen when they were in
// sight. Measured in a real window, also with the app at 130% on the smallest one.
import { expect, test, type Page } from '@playwright/test'

const SMALL = { width: 1093, height: 614 }
const ZOOMED = { width: Math.round(SMALL.width / 1.3), height: Math.round(SMALL.height / 1.3) }

async function open(page: Page, id: string, size: typeof SMALL): Promise<void> {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=${encodeURIComponent(`poe2/told/Told:${id}`)}&theme=dark`)
  await page.waitForFunction(
    () => ['ready', 'error'].includes(document.documentElement.dataset.fixtureState ?? ''),
    undefined,
    { timeout: 60_000 }
  )
  expect(await page.evaluate(() => document.documentElement.dataset.fixtureError)).toBeUndefined()
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(600)
}

/** Whether each of the two, the price first, is whole in sight, what main was told, and the way down. */
const measure = (page: Page) =>
  page.evaluate(() => {
    const roll = document.querySelector('.setup-roll')!.getBoundingClientRect()
    const rows = [...document.querySelectorAll('.told .po-setting')]
    const words = document.createRange()
    words.selectNodeContents(rows.at(-1)!.querySelector('p')!)
    const last = rows.at(-1)!.getBoundingClientRect()
    return {
      inSight: rows.map((row) => {
        const { top, bottom } = row.getBoundingClientRect()
        return top >= roll.top - 1 && bottom <= Math.min(roll.bottom, innerHeight) + 1
      }),
      countLines: new Set([...words.getClientRects()].map(({ top }) => Math.round(top))).size,
      site: Reflect.get(window, 'siteTold') ?? null,
      count: Reflect.get(window, 'countTold') ?? null,
      isCountRead: Math.min(roll.bottom, innerHeight) - last.top >= last.height * 0.9,
      saysMore: document.querySelector('.setup-more') !== null
    }
  })

for (const id of ['firstRun', 'firstRunEnglish', 'again', 'againEnglish']) {
  test(`${id}: fits the smallest window without scrolling`, async ({ page }) => {
    await open(page, id, SMALL)
    const seen = await measure(page)
    expect(seen.countLines).toBeLessThanOrEqual(3)
    expect(seen).toMatchObject({
      inSight: [true, true],
      site: 'shown',
      count: 'shown',
      saysMore: false
    })
  })

  test(`${id}: at 130% it is whole, or says that there is more below`, async ({ page }) => {
    await open(page, id, ZOOMED)
    const first = await measure(page)
    expect(first.countLines).toBeLessThanOrEqual(3)
    expect(first.saysMore).toBe(!first.inSight[1])
    expect(first.count).toBe(first.isCountRead ? 'shown' : null)
    if (first.saysMore) {
      await page.locator('.setup-more button').click()
      await page.waitForTimeout(500)
    }
    const last = await measure(page)
    expect(last).toMatchObject({ site: 'shown', count: 'shown', saysMore: false })
    expect(last.inSight[1]).toBe(true)
  })
}

test('who leaves without having them in sight is told once the first run is over', async ({
  page
}) => {
  await open(page, 'firstRun', { width: 841, height: 300 })
  expect(await measure(page)).toMatchObject({ site: null, count: null, saysMore: true })
  for (const step of ['told', 'play', 'ready']) {
    await expect(page.locator(`.setup[data-step="${step}"]`)).toBeVisible()
    await page.locator('.setup > main > footer .po-button').first().click()
  }
  await expect(page.locator('dialog[open] .told .po-setting')).toHaveCount(2)
})
