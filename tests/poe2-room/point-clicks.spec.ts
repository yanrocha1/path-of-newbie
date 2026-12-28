// A click marks a point, and nothing else does: with the real mouse, wheel and keyboard.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
type Place = readonly [number, number]

const count = async (page: Page): Promise<number> =>
  Number(await page.locator('.pl-number').textContent())
const open = async (page: Page, name: string): Promise<void> => {
  await page.goto(`/fixtures.html?id=poe2/playing/playing:${name}&theme=dark`)
  // The first page of a run is still being built when it opens.
  await page.waitForLoadState('networkidle')
  // The page is told its story twice, and the map gets to the next point on its own.
  await page.waitForTimeout(4000)
}
const settle = (page: Page): Promise<void> => page.waitForTimeout(700)
async function spot(page: Page, nth: number): Promise<Place> {
  const box = (await page.locator(`.pl-spot[aria-label^="${nth}:"]`).boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2]
}
/** Where the map shows a point the person has: the keyboard brings it to the middle. */
async function own(page: Page): Promise<Place> {
  await page.locator('.point-keys [aria-pressed="true"]').first().focus()
  await settle(page)
  const box = (await page.locator('.pl-map canvas').boundingBox())!
  return [box.x + box.width / 2, box.y + box.height / 2]
}

test('a double click marks one point', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'tabSure')
  const before = await count(page)
  await page.mouse.dblclick(...(await spot(page, 1)), { delay: 40 })
  await settle(page)
  expect(await count(page)).toBe(before + 1)
})

test('the keyboard marks one point right after the other', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'tabSure')
  const before = await count(page)
  for (const taken of [1, 2]) {
    await page.locator('.pl-spot[aria-label^="1:"]').focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => count(page)).toBe(before + taken)
  }
})

test('a click on a point unmarks it, and no other gesture does', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'tabSure')
  const before = await count(page)
  const [x, y] = await own(page)
  await page.mouse.click(x, y, { button: 'right' })
  await page.mouse.click(x, y, { button: 'middle' })
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 40, { steps: 4 })
  await page.mouse.move(x, y, { steps: 4 })
  await page.mouse.up()
  await page.mouse.down()
  await page.mouse.wheel(0, -120)
  await page.mouse.up()
  await settle(page)
  expect(await count(page)).toBe(before)
  await page.mouse.click(...(await own(page)))
  await settle(page)
  expect(await count(page)).toBeLessThan(before)
})

test('the keyboard stays on the point it marks and unmarks', async ({ page }) => {
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'tabSure')
  const before = await count(page)
  const id = await page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('.point-keys [aria-pressed="true"]')]
    all.at(-3)!.focus()
    return all.at(-3)!.dataset.point
  })
  const focused = (): Promise<string | undefined> =>
    page.evaluate(() => (document.activeElement as HTMLElement).dataset.point)
  await page.keyboard.press('Enter')
  await settle(page)
  expect(await count(page)).toBeLessThan(before)
  expect(await focused()).toBe(id)
  await page.keyboard.press('Enter')
  await settle(page)
  // It went to the place of the points the person has, or to the map once it is no longer a number.
  expect(await page.evaluate(() => document.activeElement?.closest('.pl-map') !== null)).toBe(true)
})

for (const size of SIZES) {
  // The numbers at the top of a map are the first to be covered.
  for (const name of ['tabClicked', 'secondClicked', 'treeUnclicked']) {
    test(`${name} says how many, with the way back in sight ${size.width}`, async ({ page }) => {
      await page.setViewportSize(size)
      await open(page, name)
      const undo = page.locator('.point-clicked button')
      await expect(undo).toBeInViewport({ ratio: 1 })
      // Neither a number of the map nor its tools are under it.
      const covered = await page.evaluate(() => {
        const news = document.querySelector('.point-clicked p')!.getBoundingClientRect()
        return (
          [...document.querySelectorAll<HTMLElement>('.pl-spot, .pl-tool')]
            // The order of the others only shows with the mouse on the next point.
            .filter((one) =>
              one.checkVisibility({ opacityProperty: true, visibilityProperty: true })
            )
            .filter((one) => {
              const box = one.getBoundingClientRect()
              return (
                box.left < news.right &&
                box.right > news.left &&
                box.top < news.bottom &&
                box.bottom > news.top
              )
            })
            .map((one) => one.getAttribute('aria-label'))
        )
      })
      expect(covered).toEqual([])
      await undo.click()
      await expect(undo).toHaveCount(0)
    })
  }
}
