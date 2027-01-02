// "Buscar melhorias": nothing moves while the answer comes, and no picture is larger than itself.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 1093, height: 614 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]

async function open(page: Page, id: string, size: { width: number; height: number }) {
  await page.setViewportSize(size)
  await page.goto(`/fixtures.html?id=poe2/improve/found-steps:${id}&theme=dark`)
  await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.wn-cell').first().waitFor()
  await expect
    .poll(() => page.evaluate(() => [...document.images].every(({ complete }) => complete)))
    .toBe(true)
}

/** Where each place, each step and each column is. */
const spotsOf = (page: Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      [
        ...document.querySelectorAll<HTMLElement>(
          '.wn-cell, .wn-path > li, .wn-board, .wn-board .wn-picture > img'
        )
      ].map((one, at) => {
        const { x, y, width } = one.getBoundingClientRect()
        const picture = one.closest<HTMLElement>('.wn-cell')?.dataset.place
        return [`${at} ${picture ?? one.className}`, [x, y, width].map(Math.round).join(' ')]
      })
    )
  )

for (const size of SIZES) {
  for (const [from, to] of [
    ['looking', 'attack'],
    ['lookingEnglish', 'attackEnglish']
  ] as const) {
    test(`nothing moves from ${from} to ${to} at ${size.width}`, async ({ page }) => {
      await open(page, from, size)
      const before = await spotsOf(page)
      await open(page, to, size)
      expect(await spotsOf(page)).toEqual(before)
    })
  }

  test(`no picture of a piece is drawn larger than it is at ${size.width}`, async ({ page }) => {
    await open(page, 'attack', size)
    const drawn = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLImageElement>('.wn img:not(.im-forge)')].map((one) => ({
        by: Math.min(one.clientWidth / one.naturalWidth, one.clientHeight / one.naturalHeight),
        fit: getComputedStyle(one).objectFit
      }))
    )
    expect(drawn.length).toBeGreaterThan(5)
    expect(drawn.filter(({ by, fit }) => by > 1.01 && fit !== 'scale-down')).toEqual([])
  })

  test(`the button of the first step is in view at ${size.width}`, async ({ page }) => {
    await open(page, 'attack', size)
    await expect(page.locator('.wn-beside [data-kind="main"]')).toBeInViewport({ ratio: 1 })
  })
}
