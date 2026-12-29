// The key of the two sets of weapons on the Playing map: one piece that stays still and covers
// nothing, whatever the map does, and that takes the map to the points of a set.
import { expect, test, type Page } from '@playwright/test'

const WINDOWS = [
  [1093, 614],
  [1440, 900],
  [1920, 1080]
] as const
const ZOOMS = [0.7, 1, 1.3]
const PAGES = [
  'playing/weapon-sets:playing',
  'playing/weapon-sets:playingEnglish',
  'screens/approved-screens:playingWithChat',
  'screens/approved-screens:playingWithChatEnglish'
]

test.use({ contextOptions: { reducedMotion: 'no-preference' } })

async function open(page: Page, id: string): Promise<void> {
  await page.goto(`/fixtures.html?id=poe2/${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.waitForTimeout(900)
}

/** Which other pieces of the screen it touches, and whether each of its buttons is on top. */
const look = (page: Page) =>
  page.evaluate(() => {
    const key = document.querySelector('.pl-sets')!
    // In a small window the page of the tab scrolls.
    key.scrollIntoView({ block: 'nearest' })
    const at = key.getBoundingClientRect()
    const others = [
      ...document.querySelectorAll(
        '.pl-numbers, .pl-gear, .pl-tools, .pl-warnings, .pl-head, .chat-column, .poe2 header'
      )
    ].filter((one) => {
      const { left, right, top, bottom, width } = one.getBoundingClientRect()
      return (
        width > 0 &&
        left < at.right - 1 &&
        right > at.left + 1 &&
        top < at.bottom - 1 &&
        bottom > at.top + 1
      )
    })
    const zoom = document.querySelector('.pl-tools')!.getBoundingClientRect()
    const numbers = document.querySelector('.pl-numbers')!.getBoundingClientRect()
    const cut = [...key.querySelectorAll<HTMLElement>('button, button *')].filter(
      (one) => one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).display !== 'inline'
    )
    return {
      place: [at.x, at.y, at.width, at.height].map(Math.round),
      touches: others.map((one) => String(one.className)),
      covered: [...key.querySelectorAll('button')].filter((one) => {
        const { x, y, width, height } = one.getBoundingClientRect()
        return !one.contains(document.elementFromPoint(x + width / 2, y + height / 2))
      }).length,
      cut: cut.length,
      // One thing under the other: the buttons are then in a row at the other corner.
      isBesideZoom: zoom.width > zoom.height ? zoom.right <= at.left : at.right <= zoom.left,
      overNumbers: numbers.top - at.bottom,
      isOnTheRight: at.right > numbers.left + numbers.width * 0.75
    }
  })

for (const [width, height] of WINDOWS) {
  test(`it stands over the numbers and beside the zoom at ${width}`, async ({ page }) => {
    for (const id of PAGES) {
      await page.setViewportSize({ width, height })
      await open(page, id)
      for (const zoom of ZOOMS) {
        await page.setViewportSize({
          width: Math.round(width / zoom),
          height: Math.round(height / zoom)
        })
        await page.waitForTimeout(350)
        const seen = await look(page)
        const where = `${id} at ${zoom}`
        expect(seen, where).toMatchObject({
          touches: [],
          covered: 0,
          cut: 0,
          isBesideZoom: true,
          isOnTheRight: true
        })
        expect(seen.overNumbers, where).toBeGreaterThanOrEqual(0)
        // In the dots of the screen.
        expect(seen.overNumbers * zoom, where).toBeLessThan(36)
      }
    }
  })

  test(`the map moves and it does not at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await open(page, PAGES[0]!)
    await page.evaluate(() => {
      const places = new Set<string>()
      Object.assign(window, { places })
      const note = (): void => {
        const { x, y } = document.querySelector('.pl-sets')!.getBoundingClientRect()
        places.add(`${x} ${y}`)
        requestAnimationFrame(note)
      }
      note()
    })
    const at = [width * 0.4, height * 0.6] as const
    await page.mouse.move(...at)
    await page.mouse.down()
    await page.mouse.move(at[0] + 160, at[1] - 90, { steps: 12 })
    await page.mouse.up()
    for (const by of [-100, -100, 100, 100, 100]) {
      await page.mouse.wheel(0, by)
      await page.waitForTimeout(120)
    }
    for (const set of [0, 1]) {
      await page.locator('.pl-set-see').nth(set).click()
      await page.waitForTimeout(700)
    }
    expect(
      await page.evaluate(() => (window as unknown as { places: Set<string> }).places.size)
    ).toBe(1)
  })
}

test('pressed, the map goes little by little to the points of that set', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, PAGES[0]!)
  /** How much of the middle of the map has the colour of each set. */
  const colours = (): Promise<readonly number[]> =>
    page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.pl-map canvas')!
      const { width, height } = canvas
      const { data } = canvas
        .getContext('2d')!
        .getImageData(width * 0.15, height * 0.2, width * 0.55, height * 0.55)
      let [blue, gold] = [0, 0]
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
        blue += b > 180 && b - r > 60 && r > 70 && r < 160 ? 1 : 0
        gold += r > 150 && r - b > 90 && g > 100 && r - g < 80 ? 1 : 0
      }
      return [blue, gold]
    })
  const see = page.locator('.pl-set-see')
  await see.nth(0).click()
  await page.waitForTimeout(1200)
  const first = await colours()
  await see.nth(1).click()
  await page.waitForTimeout(90)
  const between = await colours()
  await page.waitForTimeout(1200)
  const second = await colours()
  expect(first[0]!).toBeGreaterThan(first[1]! * 1.5)
  expect(second[1]!).toBeGreaterThan(second[0]! * 1.5)
  expect(between).not.toEqual(first)
  expect(between).not.toEqual(second)
})

test('the pencil opens the number of that set, and Escape closes it', async ({ page }) => {
  await page.setViewportSize({ width: 1093, height: 614 })
  await open(page, PAGES[0]!)
  await page.locator('.pl-set-fix').first().click()
  const form = page.locator('.set-room')
  await expect(form).toBeVisible()
  const box = (await form.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(1093)
  await page.keyboard.press('Escape')
  await expect(form).toHaveCount(0)
})

test('no mark of a set walks over the map of the Tree tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'playing/weapon-sets:tree')
  await expect(page.locator('.mr-map .po-set')).toHaveCount(0)
  await expect(page.locator('.mr-side .po-set').first()).toBeVisible()
  await expect(page.locator('.mr-foot .po-set')).toHaveCount(2)
})
