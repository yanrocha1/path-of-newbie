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

test('one Esc closes the window, also with the name of a symbol open', async ({ page }) => {
  await page.setViewportSize(SIZES[0]!)
  await open(page, 'empty')
  await page.locator('.report .add').hover()
  await page.locator('.poe2-tip[data-state$="open"]').waitFor()
  await page.keyboard.press('Escape')
  await expect(page.locator('dialog[open]')).toHaveCount(0)
})

/** A made-up sound: the browser of the proofs has no microphone. */
const giveMicrophone = (page: Page): Promise<unknown> =>
  page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const sound = new AudioContext()
      const tone = sound.createOscillator()
      const out = sound.createMediaStreamDestination()
      tone.connect(out)
      tone.start()
      return out.stream
    }
  })

test('the keyboard stays in the window when the voice starts and when it is given up', async ({
  page
}) => {
  await giveMicrophone(page)
  await open(page, 'speaking')
  for (const [press, then] of [
    ['.voice-bar button:first-child', '.speak'],
    ['.speak', '.voice-bar']
  ] as const) {
    await page.locator(`.report ${press}`).focus()
    await page.keyboard.press('Enter')
    await page.locator(`.report ${then}`).waitFor()
    await page.waitForTimeout(100)
    expect({ press, isInside: await focusIsInside(page) }).toEqual({ press, isInside: true })
  }
})

for (const width of [1093, 1440, 1920]) {
  test(`at ${width} the waves of the voice go from side to side`, async ({ page }) => {
    await page.setViewportSize({ width, height: Math.floor((width * 9) / 16) })
    await giveMicrophone(page)
    await open(page, 'speaking')
    await expect
      .poll(() =>
        page.locator('.voice-waves').evaluate((waves) => {
          const first = waves.firstElementChild?.getBoundingClientRect().left ?? Infinity
          return first - waves.getBoundingClientRect().left
        })
      )
      .toBeLessThan(5)
  })
}

test('with a picture and the copied item, the line of the conversation is in sight', async ({
  page
}) => {
  await page.setViewportSize(SIZES[0]!)
  await open(page, 'broken')
  await expect(page.locator('.along li')).toHaveCount(4)
  expect(await isUncovered(page, '.along li:last-child label')).toBe(true)
})

test('a shade says there is more behind the buttons, until the end', async ({ page }) => {
  const shade = (): Promise<number> =>
    page
      .locator('.report footer')
      .evaluate((foot) => Number(getComputedStyle(foot, '::after').opacity))
  await page.setViewportSize(SIZES[1]!)
  await open(page, 'broken')
  await page.locator('dialog[open]').evaluate((dialog) => dialog.scrollTo(0, 0))
  await expect.poll(shade).toBe(1)
  await page.locator('dialog[open]').evaluate((dialog) => dialog.scrollTo(0, 9999))
  await expect.poll(shade).toBeLessThan(0.1)
  // Nothing to scroll, nothing to say.
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect.poll(shade).toBe(0)
})

test('with three pictures, what takes one more looks off beside the microphone', async ({
  page
}) => {
  await open(page, 'threePhotos')
  const strength = (where: string): Promise<number> =>
    page.locator(`.report ${where}`).evaluate((button) => {
      const pen = new OffscreenCanvas(1, 1).getContext('2d')!
      // Over black, or a see-through colour would count whole.
      pen.fillRect(0, 0, 1, 1)
      pen.fillStyle = getComputedStyle(button).color
      pen.fillRect(0, 0, 1, 1)
      const [red, green, blue] = pen.getImageData(0, 0, 1, 1).data
      return red! + green! + blue!
    })
  const on = await strength('.speak')
  for (const off of ['.shoot', '.add']) {
    await expect(page.locator(`.report ${off}`)).toBeDisabled()
    await expect.poll(() => strength(off)).toBeLessThan(on * 0.6)
  }
})
