// All that comes after the next point, beside the Tree and the Atlas: in order, scrolling inside the
// column, and each line pointing at its point on the map.
import { expect, test, type Page } from '@playwright/test'

const WINDOWS = [
  [1093, 614],
  [1440, 900],
  [1920, 1080]
] as const
const LISTS = ['treeLong', 'treeLongEnglish', 'atlasLong', 'atlasLongEnglish']
const LEAST = { tree: 12, atlas: 30 }
const LIST = '.mr-then > div'

test.use({ contextOptions: { reducedMotion: 'no-preference' } })

async function open(page: Page, name: string): Promise<void> {
  await page.goto(`/fixtures.html?id=poe2/map-room/map-rooms:${name}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.waitForTimeout(700)
}
/** The picture of the map, which changes when something in it is lit. */
const picture = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector<HTMLCanvasElement>('.mr-map canvas')!.toDataURL())

for (const [width, height] of WINDOWS) {
  test(`the whole way is in the list, and it scrolls inside the column at ${width}`, async ({
    page
  }) => {
    for (const name of LISTS) {
      await page.setViewportSize({ width, height })
      await open(page, name)
      for (const zoom of [1, 1.3]) {
        await page.setViewportSize({
          width: Math.round(width / zoom),
          height: Math.round(height / zoom)
        })
        await page.waitForTimeout(300)
        const where = `${name} at ${zoom}`
        const seen = await page.evaluate((selector) => {
          const list = document.querySelector<HTMLElement>(selector)!
          const side = document.querySelector('.mr-side')!.getBoundingClientRect()
          const steps = [...list.querySelectorAll('.po-row')].map((row) =>
            Number(/\d+/.exec(row.querySelector('.po-row-aside')?.textContent ?? '1')![0])
          )
          const at = list.getBoundingClientRect()
          const looks = getComputedStyle(list)
          const fades = list.hasAttribute('data-more') && looks.maskImage !== 'none'
          list.scrollTo({ top: list.scrollHeight, behavior: 'instant' })
          return {
            steps,
            isInside: at.left >= side.left && at.right <= side.right,
            tall: at.height,
            scrolls: list.scrollHeight > list.clientHeight,
            thin: looks.scrollbarWidth,
            smooth: looks.scrollBehavior,
            fades
          }
        }, LIST)
        await page.waitForTimeout(100)
        expect(seen, where).toMatchObject({
          isInside: true,
          scrolls: true,
          thin: 'thin',
          smooth: 'smooth',
          fades: true
        })
        expect(seen.tall, where).toBeGreaterThan(100)
        expect(seen.steps.length, where).toBeGreaterThan(
          name.startsWith('tree') ? LEAST.tree : LEAST.atlas
        )
        expect(seen.steps, where).toEqual(seen.steps.toSorted((a, b) => a - b))
        // At its end there is nothing more to say.
        expect(await page.locator(LIST).getAttribute('data-more'), where).toBeNull()
        await page.locator(LIST).evaluate((list) => list.scrollTo({ top: 0, behavior: 'instant' }))
      }
    }
  })
}

for (const name of ['treeLong', 'atlasLong']) {
  test(`a line lights its point, and pressed takes the map to it: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await open(page, name)
    const row = page.locator(`${LIST} button`).nth(2)
    const title = await row.locator('b').textContent()
    const before = await picture(page)
    await row.hover()
    await page.waitForTimeout(250)
    const lit = await picture(page)
    expect(lit).not.toBe(before)
    await page.mouse.move(700, 20)
    await page.waitForTimeout(250)
    expect(await picture(page)).toBe(before)
    await row.click()
    await page.waitForTimeout(900)
    expect(await picture(page)).not.toBe(lit)
    await expect(page.locator('.point-card')).toContainText(title!)
    // The list stays, to go on to another one.
    expect(await page.locator(`${LIST} button`).count()).toBeGreaterThan(10)
  })
}

test('the points hidden by the story stay hidden in the list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'atlasLong')
  const said = await page.locator(`${LIST} b`).allTextContents()
  expect(said.some((one) => /^Ponto \d+$/.test(one))).toBe(true)
})

test('scrolling the longest list draws at once', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await open(page, 'atlasLong')
  const slow = await page.locator(LIST).evaluate(async (list) => {
    const times: number[] = []
    let last = performance.now()
    for (let nth = 0; nth < 90; nth += 1) {
      list.scrollTo({ top: (list.scrollHeight * nth) / 90, behavior: 'instant' })
      await new Promise(requestAnimationFrame)
      times.push(performance.now() - last)
      last = performance.now()
    }
    return times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)]!
  })
  expect(slow).toBeLessThan(34)
})
