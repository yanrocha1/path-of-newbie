// The numbers of the next points tell their set of weapons from the farthest zoom to the nearest.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]
/** The colours of the two sets in styles/poe2-theme.css. */
const ONE = 'rgb(111, 124, 224)'
const TWO = 'rgb(189, 143, 46)'
const CREAM = 'rgb(255, 244, 233)'
/** From as far as the map goes, so many times closer each. */
const CLOSER = [0, 1, 2, 3, 4]

type Spot = {
  order: string
  set: string | null
  isSeen: boolean
  isOnMap: boolean
  x: number
  y: number
  half: number
  color: string
  border: string
  thick: number
  ground: string
}

async function open(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=poe2/playing/${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('.pl-spot.now').waitFor()
}

const spotsOf = (page: Page): Promise<Spot[]> =>
  page.evaluate(() => {
    const map = document.querySelector('.pl-map')!.getBoundingClientRect()
    return [...document.querySelectorAll<HTMLElement>('.pl-spot')].map((spot) => {
      const { x, y, width } = spot.getBoundingClientRect()
      const look = getComputedStyle(spot)
      const half = width / 2
      const middle = { x: x + half, y: y + half }
      return {
        order: spot.textContent!,
        set: spot.dataset.set ?? null,
        isSeen: look.visibility === 'visible',
        isOnMap:
          middle.x > map.left &&
          middle.x < map.right &&
          middle.y > map.top &&
          middle.y < map.bottom,
        ...middle,
        half,
        color: look.color,
        border: look.borderColor,
        thick: Number.parseFloat(look.borderWidth),
        ground: look.backgroundColor
      }
    })
  })

const press = async (page: Page, name: RegExp, times: number): Promise<void> => {
  const button = page.locator('.pl-zoom').getByRole('button', { name })
  for (let at = 0; at < times; at += 1) {
    await button.click()
  }
  await page.waitForTimeout(400)
}

for (const id of ['playing', 'playingPair', 'second']) {
  for (const size of SIZES) {
    test(`${id}: each number is seen in the colour of its set ${size.width}`, async ({ page }) => {
      await open(page, `weapon-sets:${id}`, size)
      await press(page, /Diminuir/, 12)
      const seenSets = new Set<string | null>()
      for (const closer of CLOSER) {
        await press(page, /Aproximar|Aumentar/, closer === 0 ? 0 : 1)
        // Only the next one is there at rest; under the mouse it tells the order of the others.
        // Told, not moved there: up close it may be under the pieces.
        await page.locator('.pl-spot.now').first().dispatchEvent('pointerover')
        await page.waitForTimeout(300)
        const spots = await spotsOf(page)
        const seen = spots.filter(({ isSeen }) => isSeen)
        if (closer === 0) {
          expect(seen.map(({ order }) => order).toSorted()).toEqual(['1', '2', '3', '4', '5'])
        }
        for (const spot of seen) {
          seenSets.add(spot.set)
          const color = spot.set === '1' ? ONE : spot.set === '2' ? TWO : null
          // The next one is the lit point itself, with no number over its drawing.
          if (color && spot.order !== '1') {
            expect(spot).toMatchObject({ color: CREAM, border: color })
            expect(spot.thick).toBeGreaterThanOrEqual(3)
            // Cream has 15 on the dark of either set; in the colour of the set it had 4.4.
            expect([ONE, TWO]).not.toContain(spot.ground)
          }
          const covering = seen.filter(
            (other) =>
              other !== spot &&
              Math.hypot(other.x - spot.x, other.y - spot.y) < other.half + spot.half
          )
          expect(covering).toEqual([])
        }
      }
      expect(seenSets).toContain('1')
      expect(seenSets).toContain('2')
      await expect(page.locator('.pl-sets')).toBeVisible()
    })
  }
}

test('the next one stays lit on the map with no point to spend', async ({ page }) => {
  await open(page, 'weapon-sets:playingResting', SIZES[1]!)
  const next = (await spotsOf(page)).find(({ order }) => order === '1')!
  await expect(page.locator('.pl-spot.now')).toHaveClass(/resting/)
  expect(next).toMatchObject({ set: '1', isSeen: true, isOnMap: true })
})

test('a build without sets has no key and hides what would pile up, as before', async ({
  page
}) => {
  await open(page, 'one-notice:ahead', SIZES[1]!)
  await expect(page.locator('.pl-sets')).toHaveCount(0)
  await expect(page.locator('.pl-spot[data-set]')).toHaveCount(0)
})
