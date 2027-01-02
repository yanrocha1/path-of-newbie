// The report's window in a small app with big letters: what sends it is always in sight, and the
// keyboard never falls out of the window when a button it was on goes away.
import { expect, test, type Page } from '@playwright/test'

/** 1093 by 614 as it is, then with everything at 130%, and 700 wide with Windows enlarged too. */
const SIZES = [
  { width: 1093, height: 614 },
  { width: 841, height: 472 },
  { width: 700, height: 363 }
]
const TALL = [
  'broken',
  'threePhotos',
  'failed',
  'failedEnglish',
  'seen',
  'seenExtras',
  'onlyFileSeen'
]

async function open(page: Page, story: string): Promise<void> {
  await page.goto(`/fixtures.html?id=poe2/report/ReportProblemButton:${story}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.locator('dialog[open] .report').waitFor()
}

for (const story of TALL) {
  test(`${story}: the main button is in sight without scrolling`, async ({ page }) => {
    for (const size of SIZES) {
      await page.setViewportSize(size)
      await open(page, story)
      const main = page.locator('.report footer [data-kind="main"]')
      for (const end of [0, 9999]) {
        await page.locator('dialog[open]').evaluate((dialog, top) => dialog.scrollTo(0, top), end)
        const isOnTop = await main.evaluate((button) => {
          const { left, right, top, bottom } = button.getBoundingClientRect()
          const at = [top + 3, bottom - 3].map((y) =>
            document.elementFromPoint((left + right) / 2, y)
          )
          return at.every((one) => button.contains(one))
        })
        expect({ size, end, isOnTop }).toEqual({ size, end, isOnTop: true })
        // Down to the edge of the window: nothing passes by under the buttons.
        const isClear = await page.locator('dialog[open]').evaluate((dialog) => {
          const foot = dialog.querySelector('.report footer')!
          const { left, bottom } = foot.getBoundingClientRect()
          const edge = dialog.getBoundingClientRect().bottom
          return [bottom + 2, (bottom + edge) / 2, edge - 2].every((y) =>
            [30, 120, 300].every((x) => {
              const seen = document.elementFromPoint(left + x, y)
              return seen === foot || seen === dialog
            })
          )
        })
        expect({ size, end, isClear }).toEqual({ size, end, isClear: true })
      }
    }
  })
}

/** Of its middle, from top to bottom: nothing lies over it. */
const isUncovered = (page: Page, where: string): Promise<boolean> =>
  page.locator(where).evaluate((element) => {
    const { left, top, bottom } = element.getBoundingClientRect()
    return [top + 2, (top + bottom) / 2, bottom - 2].every((y) =>
      element.contains(document.elementFromPoint(left + 4, y))
    )
  })

test('what the window answers is in sight, also when it is lower than its form', async ({
  page
}) => {
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'failed')
  expect(await isUncovered(page, '.report .not-sent')).toBe(true)
  await open(page, 'empty')
  await page.locator('.report footer [data-kind="main"]').click()
  await page.waitForTimeout(100)
  expect(await isUncovered(page, '.report > [role="status"]')).toBe(true)
})

const focusIsInside = (page: Page): Promise<boolean> =>
  page.evaluate(
    () =>
      document.activeElement?.closest('dialog[open] .report') !== null &&
      document.activeElement !== document.body
  )

test('the keyboard stays in the window after See, Back, My reports and Send', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!)
  await open(page, 'broken')
  for (const [press, then] of [
    ['.see', '.whole'],
    ['footer [data-kind="word"]', '.compose-box'],
    ['.mine', '.my-reports'],
    ['footer button', '.compose-box'],
    ['footer [data-kind="main"]', '.received']
  ] as const) {
    await page.locator(`.report ${press}`).focus()
    await page.keyboard.press('Enter')
    await page.locator(`.report ${then}`).waitFor()
    await page.waitForTimeout(100)
    expect({ press, isInside: await focusIsInside(page) }).toEqual({ press, isInside: true })
  }
})

test('the name of a symbol shows over the window, and never under it', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!)
  await open(page, 'empty')
  for (const symbol of ['.shoot', '.add', '.speak']) {
    await page.locator(`.report ${symbol}`).hover()
    await page.locator('.poe2-tip[data-state$="open"]').waitFor()
    expect(
      await page.locator('.poe2-tip').evaluate((tip) => tip.closest('dialog[open]') !== null)
    ).toBe(true)
    await page.mouse.move(0, 0)
    await page.locator('.poe2-tip').waitFor({ state: 'detached' })
  }
})
