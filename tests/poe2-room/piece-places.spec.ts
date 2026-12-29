// The pieces where the game's inventory has them, in its proportions and all at one scale.
import { expect, test, type Page } from '@playwright/test'

const WINDOWS = [
  [1093, 614],
  [1440, 900],
  [1920, 1080]
] as const
const BOARDS = [
  'screens/piece-places:own',
  'screens/piece-places:goal',
  'screens/piece-places:goalEnglish',
  'screens/piece-places:playing',
  'screens/piece-places:playingGoal',
  'screens/approved-screens:build',
  'screens/approved-screens:buildGoalEnglish',
  'screens/approved-screens:buildWithChat',
  'screens/approved-screens:playing'
]
/** Squares wide and tall. */
const SIZES: Record<string, readonly [number, number]> = {
  weapon: [2, 4],
  offhand: [2, 4],
  helmet: [2, 2],
  body: [2, 3],
  gloves: [2, 2],
  boots: [2, 2],
  belt: [2, 1],
  amulet: [1, 1],
  ring1: [1, 1],
  ring2: [1, 1],
  lifeFlask: [1, 2],
  manaFlask: [1, 2]
}

async function open(page: Page, id: string): Promise<void> {
  await page.goto(`/fixtures.html?id=poe2/${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.waitForTimeout(900)
}
const read = (page: Page) =>
  page.evaluate(() => {
    const board = document.querySelector('.po-places')!
    const area = board.getBoundingClientRect()
    return [...board.querySelectorAll<HTMLElement>('.po-piece')].map((one) => {
      const { left, top, right, bottom, width, height } = one.getBoundingClientRect()
      const image = one.querySelector('img')
      const drawn = image?.getBoundingClientRect()
      return {
        place: one.dataset.place ?? one.style.gridArea.split(' ')[0]!,
        isTaken: 'taken' in one.dataset,
        left,
        top,
        right,
        bottom,
        width,
        height,
        isInside: left >= area.left - 1 && right <= area.right + 1 && bottom <= area.bottom + 1,
        // The drawing itself, whatever the box of the picture.
        scale: image?.naturalWidth
          ? Math.min(drawn!.width / image.naturalWidth, drawn!.height / image.naturalHeight)
          : null
      }
    })
  })

for (const [width, height] of WINDOWS) {
  test(`each piece has its squares, and one scale for all, at ${width}`, async ({ page }) => {
    for (const id of BOARDS) {
      await page.setViewportSize({ width, height })
      await open(page, id)
      for (const zoom of [1, 1.3]) {
        await page.setViewportSize({
          width: Math.round(width / zoom),
          height: Math.round(height / zoom)
        })
        await page.waitForTimeout(300)
        const where = `${id} at ${zoom}`
        const pieces = await read(page)
        const of = Object.fromEntries(pieces.map((one) => [one.place, one]))
        const square = of.ring1!.width
        expect(square, where).toBeGreaterThan(14)
        expect(
          pieces.filter(({ isInside }) => !isInside).map(({ place }) => place),
          where
        ).toEqual([])
        for (const [place, [wide, tall]] of Object.entries(SIZES)) {
          const one = of[place]
          if (one) {
            // The gaps between the squares it takes are its own too.
            const gap = (of.helmet!.width - square * 2) / 1
            expect(one.width, `${where} ${place}`).toBeCloseTo(square * wide + gap * (wide - 1), 0)
            expect(one.height, `${where} ${place}`).toBeCloseTo(square * tall + gap * (tall - 1), 0)
          }
        }
        // The body in the middle, a ring on each side of it, the amulet beside the helmet.
        const [body, first, second] = [of.body!, of.ring1!, of.ring2!]
        expect(first.right, where).toBeLessThanOrEqual(body.left)
        expect(second.left, where).toBeGreaterThanOrEqual(body.right)
        expect(first.top, where).toBeGreaterThanOrEqual(body.top)
        expect(first.bottom, where).toBeLessThanOrEqual(body.bottom + 1)
        expect(of.amulet!.left, where).toBeGreaterThanOrEqual(of.helmet!.right)
        expect(of.amulet!.bottom, where).toBeLessThanOrEqual(of.helmet!.bottom + 1)
        for (const flask of pieces.filter(({ place }) => /Flask|charm/.test(place))) {
          expect(flask.top, where).toBeGreaterThanOrEqual(of.belt!.bottom)
        }
        const scales = pieces.flatMap(({ scale }) => (scale === null ? [] : [scale]))
        expect(scales.length, where).toBeGreaterThan(5)
        expect(Math.max(...scales) / Math.min(...scales), where).toBeLessThan(1.03)
      }
    }
  })
}

test('a weapon of both hands keeps its place and dims the other', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const id of BOARDS.slice(0, 5)) {
    await open(page, id)
    const pieces = await read(page)
    expect(
      pieces.filter(({ isTaken }) => isTaken).map(({ place }) => place),
      id
    ).toEqual(['offhand'])
  }
})

test('the keyboard goes from piece to piece, and the column follows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'screens/approved-screens:build')
  await page.locator('.po-places [data-place="helmet"]').focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.po-places [aria-pressed="true"]')).toHaveAttribute(
    'data-place',
    'helmet'
  )
  await page.keyboard.press('Tab')
  await expect(page.locator('.po-places [data-place]:focus')).toHaveCount(1)
})

test('the stage is chosen in the select of the system', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, 'screens/piece-places:goal')
  const pick = page.locator('.bd-board .po-pick select')
  await expect(pick).toHaveCount(1)
  expect(await pick.evaluate((one) => getComputedStyle(one).appearance)).toBe('none')
  await pick.selectOption({ index: 1 })
  await expect(pick.locator('option:checked')).toHaveText('Nv 65–90')
})
